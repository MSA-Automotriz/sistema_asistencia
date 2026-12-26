import { Router } from 'express';
import { z } from 'zod';
import { RequestService } from '../use-cases/requests/request-service.js';
import { LeaveService } from '../use-cases/leaves/leave-service.js';
import { NotificationService } from '../use-cases/notifications/notification-service.js';
import { authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ok } from '../common/http/response.js';
import { auditEvent } from './helpers.js';
import { requestDocumentUpload } from '../middleware/file-upload.js';
import { AppError } from '../common/errors/app-error.js';

const requests = new RequestService();
const leaves = new LeaveService();
const notifications = new NotificationService();

const workPermissionSchema = z.object({
  body: z
    .object({
      startDate: z.coerce.date(),
      endDate: z.coerce.date(),
      reason: z.string().trim().min(3).max(1_000),
      documentUrl: z.string().trim().max(500).nullable().optional()
    })
    .strict()
});

const overtimeRequestSchema = z.object({
  body: z
    .object({
      date: z.coerce.date(),
      requestedMinutes: z.number().int().min(1).max(720),
      reason: z.string().trim().min(3).max(1_000)
    })
    .strict()
});

const reviewRequestSchema = z.object({
  body: z.object({ status: z.enum(['APPROVED', 'REJECTED']) }).strict()
});

const leavePeriodSchema = z.object({
  body: z
    .object({
      startDate: z.coerce.date(),
      endDate: z.coerce.date(),
      reason: z.string().trim().max(1_000).optional()
    })
    .strict()
});

const licenseSchema = z.object({
  body: z
    .object({
      startDate: z.coerce.date(),
      endDate: z.coerce.date(),
      type: z.string().trim().min(3).max(100),
      reason: z.string().trim().max(1_000).optional(),
      documentUrl: z.string().trim().max(500).nullable().optional()
    })
    .strict()
});

const leaveReviewSchema = z.object({
  body: z
    .object({
      status: z.enum(['APPROVED', 'REJECTED']),
      reviewNote: z.string().trim().max(1_000).optional()
    })
    .strict()
});

const requestListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20)
  })
  .strict();

export const requestsRouter = Router();

const formatRequestDate = (value: Date) =>
  new Intl.DateTimeFormat('es-PE', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(value);

const formatEmployeeLabel = (employee: {
  employeeCode?: string | null;
  user: { firstName: string; lastName: string };
}) => {
  const name = `${employee.user.firstName} ${employee.user.lastName}`.trim();
  return employee.employeeCode ? `${name} (${employee.employeeCode})` : name;
};

const summarizeReason = (reason?: string | null) => {
  const cleaned = reason?.trim();
  if (!cleaned) return '';
  return cleaned.length > 140 ? `${cleaned.slice(0, 137)}...` : cleaned;
};

// Subida de sustentos (PDF o Foto)
requestsRouter.post(
  '/requests/upload',
  requestDocumentUpload.single('document'),
  async (request, response) => {
    if (!request.file) {
      throw new AppError(400, 'Debe adjuntar un archivo (PDF o imagen)');
    }
    const fileUrl = `/uploads/requests/${request.file.filename}`;
    return ok(response, 'Documento de sustento subido correctamente', { url: fileUrl }, 201);
  }
);

// Permisos de trabajo (solicitud por empleado)
requestsRouter.post(
  '/requests/work-permissions',
  validate(workPermissionSchema),
  async (request, response) => {
    const created = await requests.createWorkPermission(request.auth!.sub, request.body);
    const employeeLabel = formatEmployeeLabel(created.employee);
    const start = formatRequestDate(created.startDate);
    const end = formatRequestDate(created.endDate);
    const reasonText = summarizeReason(created.reason);
    await notifications.notifyAdmins({
      title: 'Nueva solicitud de permiso laboral',
      body: `${employeeLabel} solicitó permiso laboral del ${start} al ${end}.${reasonText ? ` Motivo: ${reasonText}` : ''}`,
      type: 'WORK_PERMISSION_REQUEST',
      excludeUserId: request.auth!.sub,
      metadata: {
        requestId: created.id,
        requestType: 'work-permission',
        employeeId: created.employeeId,
        url: '/#requests'
      }
    });
    auditEvent(request, 'CREATE', 'WorkPermission', created.id);
    return ok(response, 'Solicitud de permiso enviada correctamente', created, 201);
  }
);

requestsRouter.get('/requests/work-permissions', async (request, response) =>
  ok(
    response,
    'Solicitudes de permiso obtenidas correctamente',
    await requests.listOwnWorkPermissions(request.auth!.sub)
  )
);

requestsRouter.delete('/requests/work-permissions/:id', async (request, response) =>
  ok(
    response,
    'Solicitud de permiso cancelada correctamente',
    await requests.cancelWorkPermission(request.auth!.sub, String(request.params.id))
  )
);

requestsRouter.put(
  '/requests/work-permissions/:id',
  validate(workPermissionSchema),
  async (request, response) => {
    const canManageAll = Boolean(
      request.auth?.permissions?.includes('work-permissions.update') ||
      ['sistemas', 'administrador', 'admin'].includes(String(request.auth?.role ?? '').trim().toLowerCase())
    );
    const updated = await requests.updateWorkPermission(
      request.auth!.sub,
      String(request.params.id),
      request.body,
      canManageAll
    );
    auditEvent(request, 'UPDATE', 'WorkPermission', updated.id);
    return ok(response, 'Solicitud de permiso actualizada correctamente', updated);
  }
);

requestsRouter.patch(
  '/work-permissions/:id/review',
  authorize('work-permissions.update'),
  validate(reviewRequestSchema),
  async (request, response) => {
    const reviewed = await requests.reviewWorkPermission(
      String(request.params.id),
      request.body.status,
      request.auth!.sub
    );
    await notifications.create({
      userId: reviewed.employee.user.id,
      title: 'Solicitud de permiso laboral revisada',
      body: `Su solicitud de permiso fue ${request.body.status === 'APPROVED' ? 'aprobada' : 'rechazada'}.`,
      type: 'WORK_PERMISSION_REVIEW',
      metadata: { requestId: reviewed.id, requestType: 'work-permission', url: '/#requests' }
    });
    auditEvent(request, 'REVIEW', 'WorkPermission', reviewed.id);
    return ok(response, 'Solicitud de permiso revisada correctamente', reviewed);
  }
);

// Horas extra
requestsRouter.post(
  '/requests/overtime',
  validate(overtimeRequestSchema),
  async (request, response) => {
    const created = await requests.createOvertimeRequest(request.auth!.sub, request.body);
    const employeeLabel = formatEmployeeLabel(created.employee);
    const dateLabel = formatRequestDate(created.date);
    const hours = Number((created.requestedMinutes / 60).toFixed(2));
    const reasonText = summarizeReason(created.reason);
    await notifications.notifyAdmins({
      title: 'Nueva solicitud de horas extra',
      body: `${employeeLabel} solicitó ${created.requestedMinutes} min (${hours} h) de horas extra para el ${dateLabel}.${reasonText ? ` Motivo: ${reasonText}` : ''}`,
      type: 'OVERTIME_REQUEST',
      excludeUserId: request.auth!.sub,
      metadata: {
        requestId: created.id,
        requestType: 'overtime',
        employeeId: created.employeeId,
        url: '/#requests'
      }
    });
    auditEvent(request, 'CREATE', 'OvertimeRequest', created.id);
    return ok(response, 'Solicitud de horas extra enviada correctamente', created, 201);
  }
);

requestsRouter.get('/requests/overtime', async (request, response) =>
  ok(
    response,
    'Solicitudes de horas extra obtenidas correctamente',
    await requests.listOwnOvertimeRequests(request.auth!.sub)
  )
);

requestsRouter.delete('/requests/overtime/:id', async (request, response) =>
  ok(
    response,
    'Solicitud de horas extra cancelada correctamente',
    await requests.cancelOvertimeRequest(request.auth!.sub, String(request.params.id))
  )
);

requestsRouter.put(
  '/requests/overtime/:id',
  validate(overtimeRequestSchema),
  async (request, response) => {
    const canManageAll = Boolean(
      request.auth?.permissions?.includes('overtime-requests.update') ||
      ['sistemas', 'administrador', 'admin'].includes(String(request.auth?.role ?? '').trim().toLowerCase())
    );
    const updated = await requests.updateOvertimeRequest(
      request.auth!.sub,
      String(request.params.id),
      request.body,
      canManageAll
    );
    auditEvent(request, 'UPDATE', 'OvertimeRequest', updated.id);
    return ok(response, 'Solicitud de horas extra actualizada correctamente', updated);
  }
);

requestsRouter.patch(
  '/overtime-requests/:id/review',
  authorize('overtime-requests.update'),
  validate(reviewRequestSchema),
  async (request, response) => {
    const reviewed = await requests.reviewOvertimeRequest(
      String(request.params.id),
      request.body.status,
      request.auth!.sub
    );
    await notifications.create({
      userId: reviewed.employee.user.id,
      title: 'Solicitud de horas extra revisada',
      body: `Su solicitud de horas extra fue ${request.body.status === 'APPROVED' ? 'aprobada' : 'rechazada'}.`,
      type: 'OVERTIME_REVIEW',
      metadata: { requestId: reviewed.id, requestType: 'overtime', url: '/#requests' }
    });
    auditEvent(request, 'REVIEW', 'OvertimeRequest', reviewed.id);
    return ok(response, 'Solicitud de horas extra revisada correctamente', reviewed);
  }
);

// Administración de solicitudes
requestsRouter.get(
  '/requests/admin/work-permissions',
  authorize('work-permissions.read'),
  async (request, response) => {
    const query = requestListQuerySchema.parse(request.query);
    return ok(
      response,
      'Solicitudes de permiso obtenidas correctamente',
      await requests.listWorkPermissions(query.page, query.limit)
    );
  }
);

requestsRouter.get(
  '/requests/admin/overtime',
  authorize('overtime-requests.read'),
  async (request, response) => {
    const query = requestListQuerySchema.parse(request.query);
    return ok(
      response,
      'Solicitudes de horas extra obtenidas correctamente',
      await requests.listOvertimeRequests(query.page, query.limit)
    );
  }
);

requestsRouter.get(
  '/requests/admin/vacations',
  authorize('vacations.read'),
  async (request, response) => {
    const query = requestListQuerySchema.parse(request.query);
    return ok(
      response,
      'Solicitudes de vacaciones obtenidas correctamente',
      await leaves.listVacations(query.page, query.limit)
    );
  }
);

requestsRouter.get(
  '/requests/admin/licenses',
  authorize('licenses.read'),
  async (request, response) => {
    const query = requestListQuerySchema.parse(request.query);
    return ok(
      response,
      'Solicitudes de licencia obtenidas correctamente',
      await leaves.listLicenses(query.page, query.limit)
    );
  }
);

// Vacaciones
requestsRouter.post(
  '/requests/vacations',
  validate(leavePeriodSchema),
  async (request, response) => {
    const vacation = await leaves.createVacation(request.auth!.sub, request.body);
    const employeeLabel = formatEmployeeLabel(vacation.employee);
    const start = formatRequestDate(vacation.startDate);
    const end = formatRequestDate(vacation.endDate);
    const reasonText = summarizeReason(vacation.reason);
    await notifications.notifyAdmins({
      title: 'Nueva solicitud de vacaciones',
      body: `${employeeLabel} solicitó vacaciones del ${start} al ${end}.${reasonText ? ` Motivo: ${reasonText}` : ''}`,
      type: 'VACATION_REQUEST',
      excludeUserId: request.auth!.sub,
      metadata: {
        requestId: vacation.id,
        requestType: 'vacation',
        employeeId: vacation.employeeId,
        url: '/#requests'
      }
    });
    auditEvent(request, 'CREATE', 'Vacation', vacation.id);
    return ok(response, 'Solicitud de vacaciones enviada correctamente', vacation, 201);
  }
);

requestsRouter.get('/requests/vacations', async (request, response) =>
  ok(
    response,
    'Solicitudes de vacaciones obtenidas correctamente',
    await leaves.listOwnVacations(request.auth!.sub)
  )
);

requestsRouter.delete('/requests/vacations/:id', async (request, response) => {
  const vacation = await leaves.cancelVacation(request.auth!.sub, String(request.params.id));
  auditEvent(request, 'CANCEL', 'Vacation', vacation.id);
  return ok(response, 'Solicitud de vacaciones cancelada correctamente', vacation);
});

requestsRouter.put(
  '/requests/vacations/:id',
  validate(leavePeriodSchema),
  async (request, response) => {
    const canManageAll = Boolean(
      request.auth?.permissions?.includes('vacations.update') ||
      ['sistemas', 'administrador', 'admin'].includes(String(request.auth?.role ?? '').trim().toLowerCase())
    );
    const vacation = await leaves.updateVacation(
      request.auth!.sub,
      String(request.params.id),
      request.body,
      canManageAll
    );
    auditEvent(request, 'UPDATE', 'Vacation', vacation.id);
    return ok(response, 'Solicitud de vacaciones actualizada correctamente', vacation);
  }
);

requestsRouter.patch(
  '/vacations/:id/review',
  authorize('vacations.update'),
  validate(leaveReviewSchema),
  async (request, response) => {
    const vacation = await leaves.reviewVacation(
      String(request.params.id),
      request.auth!.sub,
      request.body
    );
    await notifications.create({
      userId: vacation.employee.user.id,
      title: 'Solicitud de vacaciones revisada',
      body: `Su solicitud fue ${request.body.status === 'APPROVED' ? 'aprobada' : 'rechazada'}.`,
      type: 'VACATION_REVIEW',
      metadata: { requestId: vacation.id, requestType: 'vacation', url: '/#requests' }
    });
    auditEvent(request, 'REVIEW', 'Vacation', vacation.id);
    return ok(response, 'Solicitud de vacaciones revisada correctamente', vacation);
  }
);

// Licencias
requestsRouter.post('/requests/licenses', validate(licenseSchema), async (request, response) => {
  const license = await leaves.createLicense(request.auth!.sub, request.body);
  const employeeLabel = formatEmployeeLabel(license.employee);
  const start = formatRequestDate(license.startDate);
  const end = formatRequestDate(license.endDate);
  const reasonText = summarizeReason(license.reason);
  await notifications.notifyAdmins({
    title: 'Nueva solicitud de licencia',
    body: `${employeeLabel} solicitó licencia (${license.type}) del ${start} al ${end}.${reasonText ? ` Motivo: ${reasonText}` : ''}`,
    type: 'LICENSE_REQUEST',
    excludeUserId: request.auth!.sub,
    metadata: {
      requestId: license.id,
      requestType: 'license',
      employeeId: license.employeeId,
      url: '/#requests'
    }
  });
  auditEvent(request, 'CREATE', 'License', license.id);
  return ok(response, 'Solicitud de licencia enviada correctamente', license, 201);
});

requestsRouter.get('/requests/licenses', async (request, response) =>
  ok(
    response,
    'Solicitudes de licencia obtenidas correctamente',
    await leaves.listOwnLicenses(request.auth!.sub)
  )
);

requestsRouter.delete('/requests/licenses/:id', async (request, response) => {
  const license = await leaves.cancelLicense(request.auth!.sub, String(request.params.id));
  auditEvent(request, 'CANCEL', 'License', license.id);
  return ok(response, 'Solicitud de licencia cancelada correctamente', license);
});

requestsRouter.put(
  '/requests/licenses/:id',
  validate(licenseSchema),
  async (request, response) => {
    const canManageAll = Boolean(
      request.auth?.permissions?.includes('licenses.update') ||
      ['sistemas', 'administrador', 'admin'].includes(String(request.auth?.role ?? '').trim().toLowerCase())
    );
    const license = await leaves.updateLicense(
      request.auth!.sub,
      String(request.params.id),
      request.body,
      canManageAll
    );
    auditEvent(request, 'UPDATE', 'License', license.id);
    return ok(response, 'Solicitud de licencia actualizada correctamente', license);
  }
);

requestsRouter.patch(
  '/licenses/:id/review',
  authorize('licenses.update'),
  validate(leaveReviewSchema),
  async (request, response) => {
    const license = await leaves.reviewLicense(
      String(request.params.id),
      request.auth!.sub,
      request.body
    );
    await notifications.create({
      userId: license.employee.user.id,
      title: 'Solicitud de licencia revisada',
      body: `Su solicitud fue ${request.body.status === 'APPROVED' ? 'aprobada' : 'rechazada'}.`,
      type: 'LICENSE_REVIEW',
      metadata: { requestId: license.id, requestType: 'license', url: '/#requests' }
    });
    auditEvent(request, 'REVIEW', 'License', license.id);
    return ok(response, 'Solicitud de licencia revisada correctamente', license);
  }
);
