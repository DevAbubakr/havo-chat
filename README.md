# Havo Messenger

O‘zbekcha yopiq messenjer. Mijoz qismi React, mahalliy server Node.js, ma’lumotlar bazasi SQLite. Birinchi ishga tushirishda baza bo‘sh bo‘ladi.

## Kompyuterda ishlatish

Node.js 22.13 yoki yangiroq versiyada loyiha papkasidan bajaring.

```sh
npm ci
npm run user:add -- admin --admin
npm start
```

Terminal profil nomi va parolni so‘raydi. Parol terilayotganda ekranda ko‘rinmaydi. Brauzerda [Havo’ni oching](http://127.0.0.1:4173/). Kirgandan keyin profilingiz yonidagi qalqon tugmasi admin panelini ochadi. Unda yangi hisob yarating, admin tayinlang, parolni almashtiring yoki hisobni bloklang. Terminaldan oddiy foydalanuvchi qo‘shish uchun `npm run user:add -- LOGIN` buyrug‘ini bajaring.

## Yozishmalar

**Odamlar** bo‘limidan ism yoki @username orqali odam tanlang. Uning ismini bosib, o‘zingizga ko‘rinadigan nomni saqlang. Suhbat menyusidan tayyor fon yoki rasmingizni tanlang. Pastdagi profilingiz orqali ism, username va suratni o‘zgartiring.

Qisqich orqali 32 MiB gacha fayl yuboriladi. Rasmni kesish, videoning boshlanishi va tugashini tanlash fayl yuborilishidan oldin bajariladi. Videoni qisqartirish uchun brauzerda MediaRecorder, canvas.captureStream va Web Audio yordami kerak. Konvertatsiya tanlangan parcha davomiyligicha vaqt oladi. Xabarning menyusidan javob yozish, yo‘naltirish, tahrirlash va o‘chirish mumkin.

Bir martalik rasm ochilgach 10 soniya ko‘rinadi. Bir martalik video bir marta ochiladi. Oyna yopilsa yoki sahifa fonga o‘tsa, ochilgan media sarflanadi. Server birinchi ochish so‘rovini bazada qayd etadi va keyingi so‘rovlarni rad etadi. Media o‘rnida o‘chirilganlik yozuvi qoladi. Brauzer qurilmaning skrinshot va ekran yozuvini to‘liq taqiqlay olmaydi.

Admin arxivida o‘chirilgan xabarlar va fayllar belgi bilan asl joyida turadi. Tahrirlangan xabar va fayllarning avvalgi holatlari ham ko‘rinadi. Arxiv bir martalik media nusxalarini saqlaydi. Oddiy ishtirokchilarda qo‘lda o‘chirilgan xabar yo‘qoladi va unga tegishli fayl havolasi yopiladi. Qurilmaga avval yuklab olingan nusxalar foydalanuvchida qolishi mumkin.

## Ushbu kompyuter va yopiq sayt

Bu kompyuterda `.havo/cloud.json` sozlanganida, mahalliy dastur ham Havo saytining D1 bazasi va R2 fayl omboridan foydalanadi. Ikkala manzilda bir xil Havo login-paroli ishlaydi. Har bir manzilda alohida kirish talab qilinadi. Yozishmalar odatdagi uch soniyalik yangilanishda ko‘rinadi. Internet uzilsa, yuborish xato qaytaradi. Oldingi SQLite bazasi va media papkasi ko‘chirish vaqtidagi nusxa sifatida qoladi. Ulanish fayli xizmat kalitini saqlaydi va Git’dan chiqarilgan. Bulut rejimida terminaldan hisob yaratish uchun mavjud admin bilan kiriladi.

## Ma’lumotlar va joylashtirish

Mahalliy server akkauntlar, sessiyalar va yozishmalarni `.havo/chat.sqlite` faylida, fayllarni `.havo/media/` ichida saqlaydi. Saqlash joyini `HAVO_DATA` orqali belgilash mumkin. Zaxira nusxasini server to‘xtatilgan holda butun `.havo/` jildidan oling. Server sukut bo‘yicha faqat shu kompyuterda ochiladi. O‘z domeningizda Node serverini HTTPS reverse proxy ortiga qo‘ying va `HAVO_ORIGIN` sifatida tashqi HTTPS manzilini belgilang. Xizmat porti `PORT` orqali tanlanadi.

Sites versiyasi D1 (`DB`) va R2 (`MEDIA`) bilan ishlaydi. Lokal va hosting bazalari alohida. Hostingda birinchi adminni yaratish uchun `npm run user:add -- admin --hosted` buyrug‘i orqali o‘zingiz tanlagan parolga xesh yarating. Ko‘rsatilgan `HAVO_OWNER_LOGIN` va `HAVO_OWNER_HASH` qiymatlarini Site’ning server muhitiga kiriting va konfiguratsiyani qo‘llang. Bo‘sh bazada birinchi login so‘rovida admin yozuvi yaratiladi. Keyingi hisoblarni admin panelidan qo‘shing. Ushbu o‘zgaruvchilarni birinchi kirishdan keyin olib tashlash mumkin. Yopiq Sites manziliga platformaning kirish qoidalari ham amal qiladi.

## Keyinchalik emailni ulash

`src/future/EmailAuth.jsx` va `server/future-email.js` ro‘yxatdan o‘tish, email manzilini tasdiqlash va email orqali kirish uchun tayyorlangan. Ular asosiy kirish oqimidan uzilgan. Ulanayotganda:

1. React komponentini o‘zingiz tanlagan manzilda oching va `onLogin(user)` orqali sessiyani qabul qiling.
2. Serverda `/api/email/*` so‘rovlarini `handleEmailAuth(request, env, {sendVerification})` ga yo‘naltiring.
3. `sendVerification({email,token})` ichida pochta xizmati orqali komponent manziliga `#verify=TOKEN` bilan tugaydigan havolani yuboring. Bir martalik token 30 daqiqa amal qiladi.

Ro‘yxatdan o‘tishda server 8 belgidan kam bo‘lmagan, katta harf, raqam va maxsus belgi qatnashgan parol talab qiladi. Email tasdiqlangach hisob yaratiladi.

## Tekshirish va ishlab chiqish

`npm test` ruxsatlar, media, arxiv va email oqimiga oid integratsion testlarni ishga tushiradi. `npm run build` React va serverni yig‘adi. `npm run dev` fayllar o‘zgarganda qayta yig‘adi. Natijani brauzerda yangilang.
