const firebaseConfig = {
  apiKey: "AIzaSyDn8tmJj54U2yKxKU5tlf2HTSy4OI_Mv0c",
  authDomain: "comfortautost.firebaseapp.com",
  projectId: "comfortautost",
  storageBucket: "comfortautost.firebasestorage.app",
  messagingSenderId: "562665042483",
  appId: "1:562665042483:web:b8d4a58df0a03d0ddce946"
};

// Инициализируем Firebase (через Compat API)
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth(); // Добавлена авторизация

document.addEventListener('DOMContentLoaded', () => {
    
    const form = document.getElementById('requestForm');
    const submitBtn = document.getElementById('submitBtn');
    
    // Элементы для Telegram-кнопки
    const salonDropdown = document.getElementById('salonName');
    const telegramContainer = document.getElementById('telegramContainer');
    const telegramBtn = document.getElementById('telegramBtn');

    // Словарь ссылок на Telegram-группы для каждого салона
    // ЗАГЛУШКИ: Сюда нужно будет вставить реальные ссылки (https://t.me/...)
    const telegramLinks = {
        "lisa": "https://t.me/lisarulit_chat_example",
        "avtomir_balashiha": "https://t.me/avtomir_balashiha_example",
        "avtomir_irkutskaya": "https://t.me/avtomir_irk_example",
        "avtomir_dmitrovka": "https://t.me/avtomir_dmitrovka_example",
        "avtomir_novoryazanka": "https://t.me/avtomir_novo_example",
        "avtomir_krylatskoe": "https://t.me/avtomir_krylatskoe_example",
        "rolf_yasenevo": "https://t.me/rolf_yasenevo_example",
        "carplus_gudzon": "https://t.me/carplus_gudzon_example",
        "sim": "https://t.me/sim_example",
        "other": "https://t.me/main_admin_example" // Общая группа для неизвестных салонов
    };

    // Слушаем изменение автосалона в выпадающем списке
    salonDropdown.addEventListener('change', (event) => {
        const selectedValue = event.target.value;
        const link = telegramLinks[selectedValue];

        if (link) {
            telegramBtn.href = link;
            telegramContainer.classList.remove('hidden'); // Показываем кнопку
        } else {
            telegramContainer.classList.add('hidden'); // Прячем, если что-то пошло не так
        }
    });

    // Быстрые теги
    const quickTags = document.querySelectorAll('.quick-tag');
    const commentInput = document.getElementById('comment');
    
    quickTags.forEach(tag => {
        tag.addEventListener('click', () => {
            const currentText = commentInput.value;
            const tagText = tag.textContent;
            
            if (currentText) {
                commentInput.value = currentText + ', ' + tagText;
            } else {
                commentInput.value = tagText;
            }
            commentInput.focus();
        });
    });

    // ==========================================
    // ЛОГИКА ОТПРАВКИ ЗАЯВКИ (МЕНЕДЖЕР)
    // ==========================================
    form.addEventListener('submit', async (event) => {
        event.preventDefault(); 

        submitBtn.textContent = 'Отправка...';
        submitBtn.style.opacity = '0.7';

        const salonDropdown = document.getElementById('salonName');
        const salonText = salonDropdown.options[salonDropdown.selectedIndex].text;
        const managerStr = document.getElementById('managerName').value;
        const carStr = document.getElementById('carModel').value;
        const commentStr = document.getElementById('comment').value;

        try {
            // Реально отправляем данные в облако Firebase! (в таблицу requests)
            const docRef = await db.collection("requests").add({
                salon: salonText,
                manager: managerStr,
                car: carStr,
                comment: commentStr,
                status: "new",                      // статус новой заявки
                createdAt: firebase.firestore.FieldValue.serverTimestamp()        // штамп времени сервера
            });
            
            // Сохраняем ID заявки локально для этого менеджера
            let myRequests = JSON.parse(localStorage.getItem('myRequests') || '[]');
            myRequests.push(docRef.id);
            localStorage.setItem('myRequests', JSON.stringify(myRequests));
            
            alert('СУПЕР! Заявка улетела в облако!');
            form.reset();
            telegramContainer.classList.add('hidden'); // Прячем кнопку телеграма после отправки
        } catch (error) {
            console.error("Ошибка при сохранении: ", error);
            alert('Ошибка! База данных еще не настроена (см. инструкцию в чате).');
        } finally {
            submitBtn.textContent = 'Отправить заявку';
            submitBtn.style.opacity = '1';
        }
    });

    // ==========================================
    // ЛОГИКА ДЛЯ ЭКРАНА АДМИНА И ИСТОРИИ МЕНЕДЖЕРА
    // ==========================================
    const requestsList = document.getElementById('requestsList');
    const managerHistoryContainer = document.getElementById('managerHistoryContainer');
    const managerHistoryList = document.getElementById('managerHistoryList');
    
    // Очищаем фейковые заявки при загрузке
    requestsList.innerHTML = '<p style="color:var(--text-secondary); text-align:center; margin-top: 20px;">Загрузка заявок...</p>';
    
    // Создаем запрос, чтобы слушать все заявки, отсортированные по времени
    db.collection("requests").orderBy("createdAt", "desc").onSnapshot((snapshot) => {
        requestsList.innerHTML = ''; // Очищаем список админа
        managerHistoryList.innerHTML = ''; // Очищаем список менеджера
        
        let myRequestsIds = JSON.parse(localStorage.getItem('myRequests') || '[]');
        let hasMyRequests = false;

        if (snapshot.empty) {
            requestsList.innerHTML = '<p style="color:var(--text-secondary); text-align:center; margin-top: 20px;">Пока нет ни одной заявки.</p>';
            managerHistoryContainer.classList.add('hidden');
            return;
        }

        snapshot.forEach((doc) => {
            const data = doc.data();
            let timeStr = "Только что";
            if (data.createdAt) {
                const date = data.createdAt.toDate();
                const day = date.getDate().toString().padStart(2, '0');
                const month = (date.getMonth() + 1).toString().padStart(2, '0');
                const hours = date.getHours().toString().padStart(2, '0');
                const minutes = date.getMinutes().toString().padStart(2, '0');
                timeStr = `${day}.${month} ${hours}:${minutes}`;
            }
            
            // --- СБОРКА КАРТОЧКИ ДЛЯ АДМИНА ---
            const isAccepted = data.status === 'accepted';
            const isDone = data.status === 'done';
            const isCancelled = data.status === 'cancelled';
            
            let cardClass = 'new-request';
            let statusIndicatorHtml = '';
            let adminActionsHtml = '';
            
            if (isAccepted) {
                cardClass = 'accepted-request';
                statusIndicatorHtml = '<div class="status-indicator">В работе</div>';
                adminActionsHtml = `<button class="action-btn done-btn" data-id="${doc.id}">✅ Завершить</button>`;
            } else if (isDone) {
                cardClass = 'done-request'; // опционально стили для выполненных
                statusIndicatorHtml = '<div class="status-indicator" style="color: #00e676;">✅ Готово</div>';
                adminActionsHtml = '';
            } else if (isCancelled) {
                cardClass = 'cancelled-request';
                statusIndicatorHtml = '<div class="status-indicator" style="color: #ff4b4b;">❌ Отменена</div>';
                adminActionsHtml = '';
            } else {
                adminActionsHtml = `<button class="action-btn accept-btn" data-id="${doc.id}">Принять в работу</button>`;
            }
            
            const adminCardHtml = `
                <div class="request-card ${cardClass}">
                    <div class="card-header">
                        <span class="salon-badge">${data.salon}</span>
                        <span class="time-badge">${timeStr}</span>
                    </div>
                    <h3 class="car-title">${data.car}</h3>
                    <p class="manager-info">От: ${data.manager}</p>
                    <div class="tasks-preview">
                        <span class="task-tag" style="white-space: pre-wrap;">${data.comment}</span>
                    </div>
                    <div class="card-actions">
                        ${statusIndicatorHtml}
                        ${adminActionsHtml}
                    </div>
                </div>
            `;
            // Показываем админу все заявки
            requestsList.insertAdjacentHTML('beforeend', adminCardHtml);
            
            
            // --- СБОРКА КАРТОЧКИ ДЛЯ МЕНЕДЖЕРА ---
            if (myRequestsIds.includes(doc.id)) {
                hasMyRequests = true;
                
                let managerStatusBadge = '<span class="status-badge status-new">⏳ В ожидании (можно отменить)</span>';
                let managerAction = `<button class="cancel-request-btn" data-id="${doc.id}">❌ Отменить заявку</button>`;
                
                if (isAccepted) { managerStatusBadge = '<span class="status-badge status-accepted">🛠 Принята в работу</span>'; managerAction = ''; }
                if (isDone) { managerStatusBadge = '<span class="status-badge status-done">✅ Готово</span>'; managerAction = `<button class="hide-history-btn" data-id="${doc.id}">Скрыть из истории</button>`; }
                if (isCancelled) { managerStatusBadge = '<span class="status-badge status-cancelled">❌ Отменена</span>'; managerAction = `<button class="hide-history-btn" data-id="${doc.id}">Скрыть из истории</button>`; }

                const managerCardHtml = `
                    <div class="request-card">
                        <div class="card-header">
                            ${managerStatusBadge}
                            <span class="time-badge">${timeStr}</span>
                        </div>
                        <h3 class="car-title">${data.car}</h3>
                        <div class="tasks-preview">
                            <span class="task-tag">${data.comment}</span>
                        </div>
                        ${managerAction}
                    </div>
                `;
                managerHistoryList.insertAdjacentHTML('beforeend', managerCardHtml);
            }
        });
        
        // Показываем или скрываем блок истории менеджера
        if (hasMyRequests) {
            managerHistoryContainer.classList.remove('hidden');
        } else {
            managerHistoryContainer.classList.add('hidden');
        }

    }, (error) => {
        console.error("Ошибка при получении заявок: ", error);
        requestsList.innerHTML = `<p style="color:var(--error-color); text-align:center; margin-top:20px;">
            ⚠️ Ошибка подключения к базе.<br><br>Возможно, у вас нет прав на чтение (Security Rules возвращают false).
        </p>`;
    });

    // Обработка кликов в списке истории менеджера
    managerHistoryList.addEventListener('click', async (e) => {
        const btn = e.target;
        const id = btn.getAttribute('data-id');
        
        if (btn.classList.contains('cancel-request-btn')) {
            if (confirm('Вы уверены, что хотите отменить эту заявку?')) {
                try {
                    btn.textContent = 'Отменяем...';
                    await db.collection("requests").doc(id).update({
                        status: 'cancelled'
                    });
                } catch(err) {
                    console.error('Ошибка при отмене', err);
                    alert('Не удалось отменить. Возможно, заявка уже взята в работу.');
                    btn.textContent = '❌ Отменить заявку';
                }
            }
        } 
        else if (btn.classList.contains('hide-history-btn')) {
            // Удаляем ID из локального хранилища
            let myRequests = JSON.parse(localStorage.getItem('myRequests') || '[]');
            myRequests = myRequests.filter(reqId => reqId !== id);
            localStorage.setItem('myRequests', JSON.stringify(myRequests));
            
            // Прячем карточку визуально
            btn.closest('.request-card').style.display = 'none';
        }
    });

    // Обработка кликов в списке заявок АДМИНА
    requestsList.addEventListener('click', async (e) => {
        const btn = e.target;
        const id = btn.getAttribute('data-id');

        if (!id) return; // Кликнули не по кнопке

        if (btn.classList.contains('accept-btn')) {
            try {
                btn.textContent = 'Принимаем...';
                await db.collection("requests").doc(id).update({
                    status: 'accepted'
                });
            } catch (err) {
                console.error('Ошибка при принятии в работу', err);
                alert('Не удалось принять заявку.');
                btn.textContent = 'Принять в работу';
            }
        } 
        else if (btn.classList.contains('done-btn')) {
            if (confirm('Подтвердить завершение работ?')) {
                try {
                    btn.textContent = 'Завершаем...';
                    await db.collection("requests").doc(id).update({
                        status: 'done'
                    });
                } catch (err) {
                    console.error('Ошибка при завершении', err);
                    alert('Не удалось завершить заявку.');
                    btn.textContent = '✅ Завершить';
                }
            }
        }
    });

    // ==========================================
    // ЛОГИКА АВТОРИЗАЦИИ (Login & Logout)
    // ==========================================
    const adminLoginBtn = document.getElementById('adminLoginBtn');
    const loginScreen = document.getElementById('loginScreen');
    const managerScreen = document.getElementById('managerScreen');
    const adminScreen = document.getElementById('adminScreen');
    const pageTitle = document.getElementById('pageTitle');
    const pageSubtitle = document.getElementById('pageSubtitle');
    const loginForm = document.getElementById('loginForm');
    const loginError = document.getElementById('loginError');
    const cancelLoginBtn = document.getElementById('cancelLoginBtn');

    // Нажатие на иконку замочка -> показываем форму входа
    adminLoginBtn.addEventListener('click', () => {
        managerScreen.classList.remove('active');
        loginScreen.classList.add('active');
        pageTitle.textContent = 'Вход';
        pageSubtitle.textContent = 'Введите логин и пароль';
        adminLoginBtn.classList.add('hidden'); // прячем замочек
    });

    // Нажатие Отмена на экране входа -> возвращаемся к форме
    cancelLoginBtn.addEventListener('click', () => {
        loginScreen.classList.remove('active');
        managerScreen.classList.add('active');
        pageTitle.textContent = 'Новая Заявка';
        pageSubtitle.textContent = 'План работ по доп.оборудованию';
        adminLoginBtn.classList.remove('hidden');
        loginForm.reset();
        loginError.classList.add('hidden');
    });

    // Попытка входа
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('adminEmail').value;
        const password = document.getElementById('adminPassword').value;
        const submitBtn = loginForm.querySelector('.login-submit-btn');

        loginError.classList.add('hidden');
        submitBtn.textContent = 'Вход...';

        try {
            await auth.signInWithEmailAndPassword(email, password);
            // Если успех, сработает слушатель auth.onAuthStateChanged ниже
        } catch (error) {
            console.error(error);
            submitBtn.textContent = 'Войти';
            
            // Расшифровка ошибок Firebase
            let errorMsg = 'Ошибка авторизации';
            if (error.code === 'auth/invalid-credential' || error.code === 'auth/wrong-password' || error.code === 'auth/user-not-found') {
                errorMsg = 'Неверный email или пароль';
            } else if (error.code === 'auth/invalid-email') {
                errorMsg = 'Некорректный формат email';
            } else if (error.code === 'auth/too-many-requests') {
                errorMsg = 'Слишком много попыток. Подождите.';
            } else {
                errorMsg = `Ошибка: ${error.code}`; // Показываем точный код ошибки для дебага
            }
            
            loginError.textContent = errorMsg;
            loginError.classList.remove('hidden');
        }
    });

    // Слушатель состояния авторизации (запомнил ли нас браузер или мы только что вошли)
    auth.onAuthStateChanged((user) => {
        if (user) {
            // Пользователь вошел!
            loginScreen.classList.remove('active');
            managerScreen.classList.remove('active');
            adminScreen.classList.add('active');

            pageTitle.textContent = 'Панель Админа';
            pageSubtitle.textContent = 'Управление заявками';

            // Меняем иконку замочка на кнопку Выход
            adminLoginBtn.innerHTML = '<span class="logout-btn">Выйти</span>';
            adminLoginBtn.classList.remove('admin-login-icon');
            adminLoginBtn.title = "Выйти из аккаунта";
            adminLoginBtn.classList.remove('hidden');
            
            // Восстанавливаем оригинальное действие клика
            adminLoginBtn.onclick = () => {
                auth.signOut();
            };
            
            document.querySelector('.header h1').style.background = 'linear-gradient(to right, #ff4b4b, #ff9068)';
            document.querySelector('.header h1').style.webkitBackgroundClip = 'text';

        } else {
            // Пользователь НЕ вошел (или вышел)
            adminScreen.classList.remove('active');
            loginScreen.classList.remove('active');
            managerScreen.classList.add('active');
            
            pageTitle.textContent = 'Новая Заявка';
            pageSubtitle.textContent = 'План работ по доп.оборудованию';
            
            // Возвращаем иконку замочка
            adminLoginBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/></svg>';
            adminLoginBtn.classList.add('admin-login-icon');
            adminLoginBtn.title = "Вход для администратора";
            adminLoginBtn.onclick = null; // убираем logout клик
            
            document.querySelector('.header h1').style.background = 'linear-gradient(to right, var(--accent-color), var(--accent-hover))';
            document.querySelector('.header h1').style.webkitBackgroundClip = 'text';
            
            loginForm.reset();
            const submitBtn = loginForm.querySelector('.login-submit-btn');
            if (submitBtn) submitBtn.textContent = 'Войти';
        }
    });

});
