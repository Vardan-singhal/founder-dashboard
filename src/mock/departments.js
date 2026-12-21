// Shared workspace and department access rules for the demo and live API.
export function ensureDepartments(db) {
  db.departments ??= [];
  for (const company of db.companies) {
    const staff = db.users.filter((user) => user.companyId === company.id && user.role !== 'owner');
    const existing = db.departments.filter((department) => department.companyId === company.id);
    if (!existing.length) {
      db.departments.push({ id: `dept_${company.id}_general`, companyId: company.id, name: 'General' });
    }
    // Preserve the reporting groups of accounts created before departments existed.
    const missing = staff.filter((member) => !member.departmentId);
    for (const manager of missing.filter((member) => member.role === 'manager')) {
      const id = `dept_${manager.id}`;
      if (!db.departments.some((department) => department.id === id)) {
        db.departments.push({ id, companyId: company.id, name: `${manager.name} Team` });
      }
      manager.departmentId = id;
    }
    for (const member of missing) {
      if (!member.departmentId) member.departmentId = staff.find((manager) => manager.id === member.reportingManagerId)?.departmentId ||
        db.departments.find((department) => department.companyId === company.id)?.id;
    }
  }
}

export function visiblePeople(db, viewer) {
  return db.users.filter((person) => person.companyId === viewer.companyId &&
    (viewer.role === 'owner' || person.role === 'owner' || person.id === viewer.id ||
      (viewer.departmentId && person.departmentId === viewer.departmentId)));
}

export function meetingAttendeeIds(db, viewer, departmentId = null) {
  return new Set(visiblePeople(db, viewer).filter((person) => person.status === 'active' &&
    (!departmentId || person.role === 'owner' || person.departmentId === departmentId)).map((person) => person.id));
}
