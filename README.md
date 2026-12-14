# Ashenfall — Sumpah Gerhana

Game aksi fantasi gelap dengan kamera orang ketiga, satu arena, dan duel dua fase melawan Vael. Game menggunakan Three.js dan Web Audio.

## Langsung bermain

Buka **[dist/Ashenfall.html](dist/Ashenfall.html)** di Edge atau Chrome dengan WebGL 2. Untuk memindahkan game, cukup salin satu file HTML tersebut. Ukurannya sekitar 1 MB dan seluruh aset permainan tersedia offline.

Pilih **Mulai Perjalanan** lalu dekati Vael. Bar merah menunjukkan nyawa, bar hijau menunjukkan stamina. Penuhi bar emas di bawah nyawa Vael dengan serangan berat atau tangkisan tepat waktu untuk membuatnya terhuyung dan menerima lebih banyak kerusakan.

## Kontrol

| Tindakan | PC | Layar sentuh |
| --- | --- | --- |
| Bergerak | WASD | Geser stik kiri |
| Berlari | Tahan Shift sambil bergerak | Tarik stik melewati lingkaran hingga tepinya menyala |
| Serangan ringan | Klik kiri atau J | Pedang |
| Serangan berat | Klik kanan atau K | Pedang + |
| Berguling | Spasi dan arah gerak | Panah melingkar |
| Bertahan | Tahan F | Tahan perisai |
| Minum ramuan | R | Botol |
| Kunci atau lepas target | Q | Bidikan |
| Putar kamera | Seret layar atau gunakan tombol arah | Geser di sisi kanan |
| Jeda | Esc | Ikon jeda |

- Lepas tombol serang dan istirahat sejenak untuk mengisi stamina. Tanpa arah gerak, berguling akan membawa karakter menjauh dari Vael.
- Ketuk **F**, tombol perisai, atau **LB** sesaat sebelum serangan mengenai karakter. Tahan untuk memblokir dengan stamina. Waktu tangkisan mengikuti posisi tebasan Vael, sehingga sisi tempat kamu berdiri ikut menentukan kapan harus menangkis.
- Setelah tangkisan sempurna, tekan serangan ringan dalam **0,55 detik** untuk membalas dengan tusukan. Lanjutkan dengan serangan ringan lagi untuk menyambung kombo.
- Kamu bisa menekan hindar atau tangkis saat tebasan hampir selesai. Saat berguling, siapkan serangan menjelang kaki mendarat agar langsung menyambung. Arah guling mengikuti arah saat tombol ditekan. Hindari gelombang api dengan berguling melewatinya.
- Setiap percobaan memberi tiga ramuan. Pengaturan dan rekor waktu tercepat disimpan di browser jika penyimpanan lokal tersedia.
- Saat target terkunci, A dan D mengitari Vael. Pilih arah saat menekan Spasi untuk berguling ke samping atau mundur tanpa berbalik. Geser layar untuk melepas kunci dan putar kamera, lalu tekan Q untuk mengunci kembali. Kecepatan kamera bebas dapat diatur di Pengaturan.
- Pada layar sentuh, mulai geser di sisi kiri layar untuk memunculkan stik di bawah jari. Geser sedikit untuk berjalan pelan.
- Gamepad standar memakai stik kiri untuk bergerak, stik kanan untuk kamera bebas, tekan stik kanan untuk mengunci target, tahan A untuk berlari, B untuk berguling, LB untuk menangkis, RB dan RT untuk menyerang, X untuk minum ramuan, dan Menu untuk jeda. Nama tombol mengikuti tata letak Xbox.
- **Pengaturan → Ringan → 30 FPS** membatasi jumlah piksel, mengurangi partikel, dan memakai bayangan sederhana. Mode Adaptif mengatur resolusi saat bermain. Mode Adaptif dan Tinggi menampilkan bayangan bergerak, pantulan lingkungan pada logam, dan kilatan cahaya saat benturan. Pada layar sentuh, batas awalnya 30 FPS.

## Pengembangan

Gunakan Node.js dengan npm. Jalankan perintah ini dari folder proyek.

```sh
npm ci
npm run dev
```

| Perintah | Fungsi |
| --- | --- |
| `npm run build` | Membuat versi web di `dist/index.html` dan versi satu file di `dist/Ashenfall.html` |
| `npm run preview` | Menjalankan versi web yang sudah dibangun |
| `npm test` | Menguji simulasi duel tanpa GPU |
| `npm run test:browser` | Membangun game dan menguji satu duel offline dengan input keyboard di Edge melalui Playwright Core |

Tes browser membutuhkan Edge yang terpasang di komputer. Untuk Chrome, atur variabel lingkungan `BROWSER` ke `chrome`. Di PowerShell, gunakan `npm.cmd` jika eksekusi skrip `npm.ps1` dibatasi.

Logika pertarungan ada di [combat.js](src/combat.js). [world.js](src/world.js) mengatur kamera dan kualitas render. Model pemain, Vael, arena, langit, efek, dan musik dibuat lewat kode. [Catatan ilustrasi](ART.md) menyimpan sumber dan prompt gambar menu.

Gerak kaki pemain di [knight.js](src/knight.js) mengikuti jarak tempuh saat mengitari lawan, berlari, dan berganti arah. [warden.js](src/warden.js) mengatur perpindahan tumpuan Vael, reaksi serangan, dan gerak jubahnya. [lighting.js](src/lighting.js) membentuk pantulan langit dan cahaya api sekali saat arena dimuat. Tekstur batu, kain, dan logam dibuat secara lokal tanpa unduhan tambahan.

Versi rilis menyertakan pemberitahuan lisensi Three.js serta font Cinzel dan EB Garamond.
