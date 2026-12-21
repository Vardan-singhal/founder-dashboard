import { ApiError, route, findOr404 } from './engine';
import { coll } from './handlers.core';

function requireOwner(user) {
  if (user.role !== 'owner') throw new ApiError(403, 'Only the owner can manage departments.');
}

function departmentName(db, user, body, id) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 100) throw new ApiError(422, 'Enter a department name of up to 100 characters.');
  if (coll(db, user, 'departments').some((department) => department.id !== id && department.name.toLowerCase() === name.toLowerCase())) {
    throw new ApiError(409, 'A department with this name already exists.');
  }
  return name;
}

route('GET', '/departments', ({ db, user }) => coll(db, user, 'departments').filter((department) => user.role === 'owner' || department.id === user.departmentId), { noFail: true });
route('POST', '/departments', ({ db, user, body, uid, iso, log }) => {
  requireOwner(user);
  const department = { id: uid('dept'), companyId: user.companyId, name: departmentName(db, user, body), createdAt: iso };
  db.departments.push(department);
  log('department.created', 'department', department.id, department.name);
  return department;
}, { persistRequired: true });
route('PATCH', '/departments/:id', ({ db, user, params, body, log }) => {
  requireOwner(user);
  const department = findOr404(coll(db, user, 'departments'), params.id, 'Department');
  department.name = departmentName(db, user, body, department.id);
  log('department.updated', 'department', department.id, department.name);
  return department;
}, { persistRequired: true });
route('DELETE', '/departments/:id', ({ db, user, params, log }) => {
  requireOwner(user);
  const department = findOr404(coll(db, user, 'departments'), params.id, 'Department');
  if (coll(db, user, 'users').some((member) => member.departmentId === department.id)) {
    throw new ApiError(409, 'Move its staff to another department before deleting it.');
  }
  if (coll(db, user, 'meetings').some((meeting) => meeting.departmentId === department.id)) {
    throw new ApiError(409, 'Move its meetings to another department before deleting it.');
  }
  if (coll(db, user, 'departments').length === 1) throw new ApiError(409, 'Keep at least one department in the workspace.');
  db.departments = db.departments.filter((entry) => entry.id !== department.id);
  log('department.deleted', 'department', department.id, department.name);
  return { ok: true };
}, { persistRequired: true });
