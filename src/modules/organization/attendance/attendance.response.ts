import { compact } from '../../../common/utils/compact.js';
import type { Attendance } from './attendance.entity.js';

/**
 * The legacy `sanitizeAttendance` shape. Its employee had id, name and department when
 * the employee was loaded (lists), and the id alone otherwise (check-in, check-out).
 */
export function toAttendanceResponse(attendance: Attendance) {
  const { employee } = attendance;
  return compact({
    id: attendance.id,
    employee: employee
      ? {
          id: employee.id,
          name: employee.name,
          department: employee.departmentId,
        }
      : { id: attendance.employeeId },
    date: attendance.date,
    checkIn: attendance.checkIn,
    checkOut: attendance.checkOut,
    totalHours: attendance.totalHours,
    overtime: attendance.overtime,
    deduction: attendance.deduction,
    status: attendance.status,
    notes: attendance.notes,
    createdAt: attendance.createdAt,
    updatedAt: attendance.updatedAt,
  });
}
