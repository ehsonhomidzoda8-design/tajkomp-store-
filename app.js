const express = require('express');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const app = express();

app.use(express.json());
app.use(express.static('public'));

// ПУТЬ К БАЗЕ: Render использует папку /data для постоянного хранения
const DATA_FILE = process.env.DISK_PATH ? path.join(process.env.DISK_PATH, 'database.json') : './database.json';

function loadData() {
    if (!fs.existsSync(DATA_FILE)) return { products: [], users: [], orders: [] };
    try {
        const data = JSON.parse(fs.readFileSync(DATA_FILE));
        if (!data.orders) data.orders = [];
        return data;
    } catch (e) {
        return { products: [], users: [], orders: [] };
    }
}

function saveData(data) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

let db = loadData();

// --- НАСТРОЙКИ ТЕЛЕГРАМ (Берем из настроек Render для безопасности) ---
const BOT_TOKEN = process.env.BOT_TOKEN || '7752165027:AAFxrSHwGPZGJnbI9NnEUe_M6qnVbZHUj-c';
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || '8086096270';

// API МАРШРУТЫ
app.get('/api/products', (req, res) => res.json(db.products));

app.post('/api/admin/add', (req, res) => {
    const { name, category, price, oldPrice, images, specs, inStock } = req.body;
    const newProduct = { id: Date.now(), name, category, price: Number(price), oldPrice: oldPrice ? Number(oldPrice) : null, images: images || [], specs: specs || "", inStock: inStock !== undefined ? inStock : true };
    db.products.push(newProduct);
    saveData(db);
    res.status(201).json(newProduct);
});

app.put('/api/admin/product/:id', (req, res) => {
    const id = Number(req.params.id);
    const index = db.products.findIndex(p => p.id === id);
    if (index !== -1) {
        db.products[index] = { ...req.body, id, price: Number(req.body.price), oldPrice: req.body.oldPrice ? Number(req.body.oldPrice) : null };
        saveData(db);
        res.json({ success: true });
    } else res.status(404).json({ error: "Товар не найден" });
});

app.delete('/api/admin/product/:id', (req, res) => {
    db.products = db.products.filter(p => p.id !== Number(req.params.id));
    saveData(db);
    res.json({ success: true });
});

app.get('/api/admin/users', (req, res) => res.json(db.users));
app.get('/api/admin/orders', (req, res) => res.json(db.orders));

app.post('/api/auth', (req, res) => {
    const { phone, password } = req.body;
    let user = db.users.find(u => u.phone === phone);
    if (!user) {
        user = { phone, password, createdAt: new Date() };
        db.users.push(user);
        saveData(db);
    }
    if (user.password === password) res.json({ success: true, user });
    else res.status(401).json({ error: "Неверный пароль" });
});

app.post('/api/order', async (req, res) => {
    const { cart, paymentMethod, total, userPhone, monthly } = req.body;
    const newOrder = { id: Date.now(), userPhone, items: cart.map(i => i.name), total, paymentMethod, date: new Date().toLocaleString() };
    db.orders.push(newOrder);
    saveData(db);

    let message = `<b>🚀 НОВЫЙ ЗАКАЗ TajKomp!</b>\n\n👤 <b>Клиент:</b> ${userPhone}\n💳 <b>Оплата:</b> ${paymentMethod}\n`;
    if (monthly) message += `📈 <b>Рассрочка:</b> ${monthly} TJS/мес\n`;
    message += `💰 <b>Итого:</b> ${total} TJS\n\n<b>📦 Товары:</b>\n`;
    cart.forEach((item, i) => { message += `${i + 1}. ${item.name.replace(/</g, "&lt;")} (${item.price} TJS)\n`; });

    try {
        await axios.post(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, { chat_id: ADMIN_CHAT_ID, text: message, parse_mode: 'HTML' });
        res.status(200).json({ success: true });
    } catch (e) { res.status(500).json({ error: "Ошибка Telegram" }); }
});

// ЗАПУСК: Порт берется из переменной окружения Render
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 TajKomp запущен на порту ${PORT}`);
});