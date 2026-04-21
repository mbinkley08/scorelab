export function isAtLeast18(dob: Date, today: Date = new Date()): boolean {
  const eighteenth = new Date(dob);
  eighteenth.setFullYear(eighteenth.getFullYear() + 18);
  return today >= eighteenth;
}
