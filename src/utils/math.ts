export function transposeMatrix<T>(m: T[][]): T[][] {
  return m[0].map((_, i) => m.map((row) => row[i]));
}

export function standardDeviation(arr: number[]) {
  const avg = arr.reduce((sum, item) => sum + item, 0) / arr.length;
  return Math.sqrt(
    arr.reduce((sum, item) => sum + Math.pow(item - avg, 2), 0) / arr.length,
  );
}
