BLINGING — нативний Android/iOS-застосунок на Expo + React Native

Вже реалізовано в коді:
- темний інтерфейс і логотип-кораблик;
- реєстрація та вхід через Firebase email/password;
- унікальний @username;
- пошук користувача за точним @username;
- приватні чати 1-на-1 між різними акаунтами;
- повідомлення в реальному часі через Cloud Firestore;
- редагування відображуваного імені;
- вкладки Дзвінки та Стрічка (поки інформаційні заглушки).

Це рання тестова збірка. Дзвінки, відеострічка, Google/SMS-вхід, Blinging Drops,
завантаження аватарів і пошук за телефоном ще не реалізовані.
Для тесту чатів потрібні Firebase-проєкт і встановлені Firestore Rules.

ПІДГОТОВКА FIREBASE (один раз власником проєкту):
1. Створи Firebase project у Firebase Console.
2. Додай Web App у налаштуваннях Firebase project (це лише конфігурація SDK; сам Blinging лишається нативним застосунком).
3. У Authentication увімкни Email/Password.
4. У Firestore Database створи базу даних.
5. Відкрий Project settings → General → Your apps → SDK setup and configuration → Config.
6. Скопіюй значення у локальний файл .env на основі .env.example:
   EXPO_PUBLIC_FIREBASE_API_KEY
   EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN
   EXPO_PUBLIC_FIREBASE_PROJECT_ID
   EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET
   EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
   EXPO_PUBLIC_FIREBASE_APP_ID
7. Не коміть .env у GitHub. Він уже виключений через .gitignore.
8. У Firestore → Rules встав вміст firestore.rules з цього репозиторію та натисни Publish.

ЗАПУСК ДЛЯ РОЗРОБКИ:
1. Встанови Node.js LTS.
2. Завантаж репозиторій.
3. Створи .env за зразком .env.example і заповни конфіг Firebase.
4. npm install
5. npx expo start
6. Для Android-емулятора натисни a. Для телефонів використовуй тестову збірку через EAS.

APK ДЛЯ П'ЯТИ ТЕСТУВАЛЬНИКІВ:
1. Встанови EAS CLI: npm install -g eas-cli
2. Увійди у свій Expo account: eas login
3. У Expo Dashboard відкрий свій проєкт → Environment Variables і додай для середовища **preview** такі шість змінних: `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`, `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `EXPO_PUBLIC_FIREBASE_APP_ID`.
   Це публічна Firebase client-конфігурація, яка вшивається у клієнтський APK, а не секрети. Локальний `.env` самостійно не передається до EAS.
4. Після додавання змінних створи нову preview APK збірку, щоб конфігурація потрапила в неї.
5. Запусти: eas build --platform android --profile preview
6. Після успішного завершення EAS надасть APK. Встановіть його на тестові Android-пристрої.
7. Кожен тестувальник реєструється зі своїм тестовим email, паролем і унікальним @username.
8. Щоб почати чат, відкрий «Пошук», введи точний @username іншого тестувальника та натисни «Написати повідомлення».

ВАЖЛИВО:
- Зараз реєстрація через email/password; не використовуйте особисті паролі від пошти.
- Не публікуй service-account ключі, токени або паролі.
- Firebase client config потрібен застосунку, але .env не слід комітити у відкритий репозиторій.
- Не вмикай відкритні правила Firestore на кшталт allow read, write: if true.
- Перед тестом перевір, що правила Firestore опубліковані саме з firestore.rules.
- APK ще не зібраний і не перевірений на пристроях.

ПОДАЛЬШІ ЕТАПИ:
1. Вхід через Google і SMS.
2. Пошук за номером із приватністю та обмеженням запитів.
3. Серверна логіка Blinging Drops.
4. Стрічка постів/відео, лайки та коментарі.
5. Голосові/відеодзвінки через WebRTC та сервер сигналізації.
6. Завантаження аватарів, модерація, блокування/скарги й видалення акаунта.
