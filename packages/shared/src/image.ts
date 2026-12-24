/** ย่อรูปในเครื่องก่อนส่ง ส่งเร็ว และตัดพิกัดที่ถ่ายซึ่งติดมากับรูปออกด้วย */
export async function shrink(file: File, longest = 1600, quality = 0.85): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('เปิดรูปนี้ไม่ได้ ลองใช้รูป JPG หรือ PNG');
  });
  const scale = Math.min(1, longest / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const draw = canvas.getContext('2d');
  if (!draw) throw new Error('เบราว์เซอร์นี้ย่อรูปไม่ได้');
  draw.fillStyle = '#fff';
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('ย่อรูปไม่สำเร็จ'))),
      'image/jpeg',
      quality,
    ),
  );
}
