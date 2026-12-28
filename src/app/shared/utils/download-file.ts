/** Tải nội dung tệp xuống máy người dùng ngay lập tức. */
export function downloadFile(file: Blob, filename: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  // Chờ trình duyệt bắt đầu tải rồi mới giải phóng địa chỉ tạm.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
