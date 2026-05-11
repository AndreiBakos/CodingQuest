export function deepEqual(a: any, b: any): boolean {
  if (a === b) return true;
  const bothObjects = typeof a === 'object' && typeof b === 'object';
  if (bothObjects) {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch (err) {
      console.warn('Comparison failed', err);
      return false;
    }
  }
  return false;
}
