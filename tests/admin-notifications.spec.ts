import { beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { AttendanceStatus, AttendanceType, NotificationChannel, RequestStatus, UserStatus } from '@prisma/client';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/database/prisma.js';
import { NotificationService } from '../src/use-cases/notifications/notification-service.js';
import { PushService } from '../src/use-cases/notifications/push-service.js';
import { RegisterAttendance } from '../src/use-cases/attendance/register-attendance.js';
import { AttendanceOperationsService } from '../src/use-cases/attendance/attendance-operations-service.js';
import { RequestService } from '../src/use-cases/requests/request-service.js';
import { LeaveService } from '../src/use-cases/leaves/leave-service.js';

const buildAuthToken = (userId = 'emp-user-1') =>
  jwt.sign({ sub: userId, sid: 'sess-test-1', role: 'Empleado', permissions: [] }, env.JWT_SECRET, {
    expiresIn: '1h'
  });

const mockAuthenticatedSession = () => {
  vi.spyOn(prisma.session, 'findFirst').mockResolvedValue({ id: 'sess-test-1' } as never);
  vi.spyOn(prisma.session, 'update').mockResolvedValue({ id: 'sess-test-1' } as never);
  vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ id: 'audit-1' } as never);
};

describe('NotificationService.notifyAdmins', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('notifies all active Admin and Sistemas users excluding the actor and sends Web Push', async () => {
    const findManySpy = vi.spyOn(prisma.user, 'findMany').mockResolvedValue([
      { id: 'admin-1', email: 'admin1@msaautomotriz.com' },
      { id: 'sistemas-1', email: 'sistemas@msaautomotriz.com' }
    ] as never);

    const createManySpy = vi
      .spyOn(prisma.notification, 'createMany')
      .mockResolvedValue({ count: 2 });

    const pushManySpy = vi
      .spyOn(PushService.prototype, 'sendNotificationToMany')
      .mockResolvedValue(undefined);

    const service = new NotificationService();
    const recipients = await service.notifyAdmins({
      title: 'Nueva marcación: Entrada',
      body: 'Juan Pérez (EMP-0002) registró entrada a las 08:05 en Sede Principal.',
      type: 'ADMIN_ATTENDANCE',
      excludeUserId: 'emp-user-1',
      metadata: { attendanceId: 'att-1', url: '/#history' }
    });

    expect(recipients).toEqual(['admin-1', 'sistemas-1']);
    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: UserStatus.ACTIVE,
          id: { not: 'emp-user-1' }
        })
      })
    );
    expect(createManySpy).toHaveBeenCalledWith({
      data: [
        {
          userId: 'admin-1',
          title: 'Nueva marcación: Entrada',
          body: 'Juan Pérez (EMP-0002) registró entrada a las 08:05 en Sede Principal.',
          type: 'ADMIN_ATTENDANCE',
          channel: NotificationChannel.IN_APP,
          metadata: { attendanceId: 'att-1', url: '/#history' }
        },
        {
          userId: 'sistemas-1',
          title: 'Nueva marcación: Entrada',
          body: 'Juan Pérez (EMP-0002) registró entrada a las 08:05 en Sede Principal.',
          type: 'ADMIN_ATTENDANCE',
          channel: NotificationChannel.IN_APP,
          metadata: { attendanceId: 'att-1', url: '/#history' }
        }
      ]
    });
    expect(pushManySpy).toHaveBeenCalledWith(['admin-1', 'sistemas-1'], {
      title: 'Nueva marcación: Entrada',
      body: 'Juan Pérez (EMP-0002) registró entrada a las 08:05 en Sede Principal.',
      type: 'ADMIN_ATTENDANCE',
      url: '/#history'
    });
  });

  it('returns an empty list and skips createMany/push when no admins match', async () => {
    vi.spyOn(prisma.user, 'findMany').mockResolvedValue([] as never);
    const createManySpy = vi.spyOn(prisma.notification, 'createMany');
    const pushManySpy = vi.spyOn(PushService.prototype, 'sendNotificationToMany');

    const service = new NotificationService();
    const recipients = await service.notifyAdmins({
      title: 'Nueva solicitud de permiso laboral',
      body: 'Detalle de prueba',
      type: 'WORK_PERMISSION_REQUEST',
      excludeUserId: 'only-admin'
    });

    expect(recipients).toEqual([]);
    expect(createManySpy).not.toHaveBeenCalled();
    expect(pushManySpy).not.toHaveBeenCalled();
  });
});

describe('Admin notification triggers on attendance and requests', () => {
  const token = buildAuthToken('emp-user-1');

  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuthenticatedSession();
  });

  it('notifies admins when a user clocks in with attendance/check', async () => {
    vi.spyOn(RegisterAttendance.prototype, 'execute').mockResolvedValue({
      id: 'att-101',
      employeeId: 'emp-1',
      siteId: 'site-1',
      type: AttendanceType.CHECK_IN,
      status: AttendanceStatus.LATE,
      recordedAt: new Date('2026-12-26T13:20:00.000Z'),
      excessMinutes: 20
    } as never);
    vi.spyOn(prisma.employee, 'findUnique').mockResolvedValue({
      employeeCode: 'EMP-0010',
      user: { firstName: 'Carlos', lastName: 'Ramos' },
      company: { timeZone: 'America/Lima' }
    } as never);
    vi.spyOn(prisma.site, 'findUnique').mockResolvedValue({ name: 'Sede Principal' } as never);

    const createSpy = vi.spyOn(NotificationService.prototype, 'create').mockResolvedValue({} as never);
    const notifyAdminsSpy = vi
      .spyOn(NotificationService.prototype, 'notifyAdmins')
      .mockResolvedValue(['admin-1']);

    const res = await request(app)
      .post('/api/v1/attendance/check')
      .set('Authorization', `Bearer ${token}`)
      .send({ latitude: -12.046374, longitude: -77.042793, type: 'CHECK_IN' });

    expect(res.status).toBe(201);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(notifyAdminsSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Marcación con tardanza: Entrada',
        type: 'ADMIN_LATE_ATTENDANCE',
        excludeUserId: 'emp-user-1',
        metadata: expect.objectContaining({ url: '/#history', attendanceId: 'att-101' })
      })
    );
    expect(notifyAdminsSpy.mock.calls[0][0].body).toContain('Carlos Ramos (EMP-0010)');
    expect(notifyAdminsSpy.mock.calls[0][0].body).toContain('Sede Principal');
  });

  it('notifies admins when offline attendance is synchronized', async () => {
    vi.spyOn(AttendanceOperationsService.prototype, 'synchronizeOfflineAttendance').mockResolvedValue({
      id: 'att-off-1',
      employeeId: 'emp-1',
      siteId: 'site-1',
      type: AttendanceType.BREAK_OUT,
      status: AttendanceStatus.ON_TIME,
      recordedAt: new Date('2026-12-26T18:00:00.000Z'),
      excessMinutes: null
    } as never);
    vi.spyOn(prisma.employee, 'findUnique').mockResolvedValue({
      employeeCode: 'EMP-0010',
      user: { firstName: 'Carlos', lastName: 'Ramos' },
      company: { timeZone: 'America/Lima' }
    } as never);
    vi.spyOn(prisma.site, 'findUnique').mockResolvedValue({ name: 'Sede Principal' } as never);

    vi.spyOn(NotificationService.prototype, 'create').mockResolvedValue({} as never);
    const notifyAdminsSpy = vi
      .spyOn(NotificationService.prototype, 'notifyAdmins')
      .mockResolvedValue(['admin-1']);

    const res = await request(app)
      .post('/api/v1/attendance/offline-sync')
      .set('Authorization', `Bearer ${token}`)
      .send({
        offlineToken: 'token-offline-valido-1234567890',
        latitude: -12.046374,
        longitude: -77.042793,
        type: 'BREAK_OUT',
        recordedAt: '2026-12-26T18:00:00.000Z'
      });

    expect(res.status).toBe(201);
    expect(notifyAdminsSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Nueva marcación: Salida a refrigerio',
        excludeUserId: 'emp-user-1',
        metadata: expect.objectContaining({ offline: true, url: '/#history' })
      })
    );
  });

  it('notifies admins when a user requests work permission, overtime, vacation, or license', async () => {
    const employee = {
      id: 'emp-1',
      employeeCode: 'EMP-0010',
      user: { id: 'emp-user-1', firstName: 'Ana', lastName: 'Torres', email: 'ana@msa.com' }
    };
    const notifyAdminsSpy = vi
      .spyOn(NotificationService.prototype, 'notifyAdmins')
      .mockResolvedValue(['admin-1']);

    vi.spyOn(RequestService.prototype, 'createWorkPermission').mockResolvedValue({
      id: 'wp-1',
      employeeId: 'emp-1',
      startDate: new Date('2026-12-28T00:00:00.000Z'),
      endDate: new Date('2026-12-28T00:00:00.000Z'),
      reason: 'Cita médica',
      status: RequestStatus.PENDING,
      employee
    } as never);

    vi.spyOn(RequestService.prototype, 'createOvertimeRequest').mockResolvedValue({
      id: 'ot-1',
      employeeId: 'emp-1',
      date: new Date('2026-12-28T00:00:00.000Z'),
      requestedMinutes: 120,
      reason: 'Cierre de inventario',
      status: RequestStatus.PENDING,
      employee
    } as never);

    vi.spyOn(LeaveService.prototype, 'createVacation').mockResolvedValue({
      id: 'vac-1',
      employeeId: 'emp-1',
      startDate: new Date('2027-01-05T00:00:00.000Z'),
      endDate: new Date('2027-01-12T00:00:00.000Z'),
      reason: 'Descanso anual',
      status: RequestStatus.PENDING,
      employee
    } as never);

    vi.spyOn(LeaveService.prototype, 'createLicense').mockResolvedValue({
      id: 'lic-1',
      employeeId: 'emp-1',
      startDate: new Date('2026-12-29T00:00:00.000Z'),
      endDate: new Date('2026-12-30T00:00:00.000Z'),
      type: 'Médica',
      reason: 'Descanso médico',
      status: RequestStatus.PENDING,
      employee
    } as never);

    const wpRes = await request(app)
      .post('/api/v1/requests/work-permissions')
      .set('Authorization', `Bearer ${token}`)
      .send({ startDate: '2026-12-28', endDate: '2026-12-28', reason: 'Cita médica' });
    expect(wpRes.status).toBe(201);

    const otRes = await request(app)
      .post('/api/v1/requests/overtime')
      .set('Authorization', `Bearer ${token}`)
      .send({ date: '2026-12-28', requestedMinutes: 120, reason: 'Cierre de inventario' });
    expect(otRes.status).toBe(201);

    const vacRes = await request(app)
      .post('/api/v1/requests/vacations')
      .set('Authorization', `Bearer ${token}`)
      .send({ startDate: '2027-01-05', endDate: '2027-01-12', reason: 'Descanso anual' });
    expect(vacRes.status).toBe(201);

    const licRes = await request(app)
      .post('/api/v1/requests/licenses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        startDate: '2026-12-29',
        endDate: '2026-12-30',
        type: 'Médica',
        reason: 'Descanso médico'
      });
    expect(licRes.status).toBe(201);

    expect(notifyAdminsSpy).toHaveBeenCalledTimes(4);
    expect(notifyAdminsSpy.mock.calls.map((c) => c[0].type)).toEqual([
      'WORK_PERMISSION_REQUEST',
      'OVERTIME_REQUEST',
      'VACATION_REQUEST',
      'LICENSE_REQUEST'
    ]);
    for (const [payload] of notifyAdminsSpy.mock.calls) {
      expect(payload.excludeUserId).toBe('emp-user-1');
      expect(payload.body).toContain('Ana Torres (EMP-0010)');
      expect(payload.metadata).toEqual(expect.objectContaining({ url: '/#requests' }));
    }
  });
});
