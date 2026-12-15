// Menampilkan notifikasi Komisio walaupun situs sedang ditutup. Tidak menyimpan cache apa pun.
self.addEventListener("push", (event) => {
  const { judul, isi, tautan } = event.data.json();
  const url = new URL(tautan, location.origin);
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((pages) => {
      // Halamannya sedang dibuka dan dilihat: isinya sudah diperbarui sendiri.
      if (pages.some((p) => p.focused && new URL(p.url).pathname === url.pathname)) return;
      return registration.showNotification(judul, {
        body: isi,
        icon: "/icon-192.png",
        tag: url.pathname, // kabar baru dari pesanan yang sama menggantikan yang lama
        renotify: true,
        data: url.href,
      });
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((pages) => {
      const sama = pages.find((p) => new URL(p.url).pathname === new URL(url).pathname);
      return sama ? sama.focus() : clients.openWindow(url);
    }),
  );
});
