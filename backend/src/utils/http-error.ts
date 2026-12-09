// Error dengan kode status HTTP. Lempar dari controller/service,
// lalu error-handler mengubahnya menjadi respons JSON yang seragam.
//
// Contoh:
//   throw new HttpError(409, "Slot penuh");
//   throw new HttpError(403, "File final hanya bisa diunduh setelah pesanan Selesai");
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}
