import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, collection, addDoc, onSnapshot, getDocs, setDoc, query } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const appId = typeof __app_id !== 'undefined' ? __app_id : 'birthday-phone-1010-v3';
const rawConfig = typeof __firebase_config !== 'undefined' ? __firebase_config : null;
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

const defaultFirebaseConfig = {
    apiKey: "AIzaSyD-FallbackKeyPlaceholderForIndependentRunOnly",
    authDomain: "birthday-phone-1010-v3.firebaseapp.com",
    projectId: "birthday-phone-1010-v3",
    storageBucket: "birthday-phone-1010-v3.appspot.com",
    messagingSenderId: "123456789012",
    appId: "1:123456789012:web:abcde12345"
};

let firebaseConfig = defaultFirebaseConfig;
if (rawConfig) {
    try {
        firebaseConfig = typeof rawConfig === 'string' ? JSON.parse(rawConfig) : rawConfig;
    } catch (e) {
        console.error("Lỗi parse cấu hình Firebase:", e);
        firebaseConfig = defaultFirebaseConfig;
    }
}

let appInstance, db, auth;
try {
    appInstance = initializeApp(firebaseConfig);
    db = getFirestore(appInstance);
    auth = getAuth(appInstance);
} catch (e) {
    console.error("Lỗi khởi tạo Firebase.", e);
}

// Theo dõi vai trò người dùng
const urlParams = new URLSearchParams(window.location.search);
let currentRole = urlParams.get('role') || localStorage.getItem('birthday_phone_role') || 'friend';
window.currentRole = currentRole;

const CORRECT_PIN = "1010";
let enteredPin = "";
let audioCtx = null;
let melodyTimeout = null;
let isMelodyPlaying = false;
let musicProgressInterval = null;
let musicAudioElement = null;
let isMusicPlaying = false;

let viewMonth = new Date().getMonth(); 
let viewYear = new Date().getFullYear();

let savedPhotos = [];
try {
    savedPhotos = JSON.parse(localStorage.getItem('smartphone_captured_photos')) || [];
} catch (e) {
    savedPhotos = [];
}

// Quản lý trạng thái mở app
let appFirstOpens = {
    'calendar-app': true,
    'letter-app': true,
    'beer-app': true,
    'pickleball-app': true,
    'camera-app': true,
    'music-app': true,
    'photos-app': true
};

// Khởi tạo tin nhắn ngoại tuyến mặc định ban đầu
window.offlineMessages = [
    {
        sender: 'stranger',
        text: "Chào bạn, chúc bạn một ngày thật đặc biệt! 🌟",
        timestamp: Date.now() - 10000
    }
];

// Khai báo kịch bản kịch bản trò chuyện theo ngữ cảnh (States)
const chatScenarios = {
    login: {
        message: "Tớ biết ngay cậu sẽ mở được khóa mà! Mừng cậu đến với thế giới 10/10 nha! 🥳✨",
        replies: [
            { text: "Cảm ơn nha! Trông điện thoại này xịn xò quá! 🤩" },
            { text: "Bất ngờ thật luôn á! Cậu tự làm hết luôn hả? 💻" },
            { text: "Mật mã 10/10 dễ thương ghê! Để mình đi khám phá thử..." }
        ]
    },
    calendar: {
        message: "Bạn vừa mở Lịch hệ thống đúng không? Đừng quên ngày 10/10 đặc biệt của chúng mình nha! 📅❤️",
        replies: [
            { text: "Mình nhớ rồi nha! Đã đánh dấu ngày này rồi 🫡" },
            { text: "Ngày đặc biệt nên nhìn nổi bật nhất lịch luôn kìa!" }
        ]
    },
    letter: {
        message: "Bức thư tay tự do viết này có thể gõ nội dung tùy ý đó nha! Hãy viết những điều tốt lành nhất nhé! 📝✨",
        replies: [
            { text: "Ý tưởng này dễ thương thật sự luôn!" },
            { text: "Mình sẽ viết một điều ước thật tuyệt vời tại đây." }
        ]
    },
    beer: {
        message: "Vòi rót bia hơi mát lạnh vẫn đang trong quá trình ủ men nâng cấp, lúc nào xong làm chầu bia thật nha! 🍻",
        replies: [
            { text: "Kèo này duyệt luôn! Hứa là không say không về nhé!" },
            { text: "Nhìn vòi bia làm mình cũng thèm đi nhậu ghê!" }
        ]
    },
    pickleball: {
        message: "Sân Pickleball đang căng lại lưới chút xíu. Bạn có muốn đặt lịch giao hữu một trận sắp tới không? 🏓",
        replies: [
            { text: "Giao lưu luôn chứ sợ gì! Sắp xếp lịch sớm nha!" },
            { text: "Để mình đi tập luyện thêm rồi thách đấu sau nhé!" }
        ]
    },
    camera: {
        message: "Máy ảnh ảo này sẽ chụp lại khoảnh khắc của bạn và tự tạo thiệp bưu thiếp sinh nhật độc quyền đó! Chụp thử đi! 📸",
        replies: [
            { text: "Để mình chụp thử một bức xem thế nào!" },
            { text: "Hay quá, ảnh chụp sẽ lưu ở đâu vậy bạn?" }
        ]
    },
    photos: {
        message: "Toàn bộ postcard dễ thương bạn chụp từ camera ảo đều được gom về lưu trữ ở Album này nè! 🖼️",
        replies: [
            { text: "Wow, ảnh lưu sắc nét thật sự!" },
            { text: "Mình chụp nhiều quá có bị đầy bộ nhớ không?" }
        ]
    },
    music: {
        message: "Khúc nhạc Symphony Of Birthday đang phát bập bùng êm tai chứ? Đĩa than còn tự xoay nữa kìa! 🎵💿",
        replies: [
            { text: "Nhạc nghe chill thật sự, đúng vibe sinh nhật luôn!" },
            { text: "Vừa lướt máy vừa nghe nhạc thế này thích ghê." }
        ]
    }
};

// Các phản hồi thông minh tương ứng từ "Người lạ"
const chatbotResponses = {
    "Cảm ơn nha! Trông điện thoại này xịn xò quá! 🤩": "Hihi cậu thích là tớ vui rồi! Trong này còn nhiều app lắm, khám phá tiếp đi nhé! 🥰",
    "Bất ngờ thật luôn á! Cậu tự làm hết luôn hả? 💻": "Đúng rùi đó! Tớ đã tỉ mỉ chuẩn bị từng tính năng một để dành tặng riêng cho cậu ngày 10/10 đấy! 😉",
    "Mật mã 10/10 dễ thương ghê! Để mình đi khám phá thử...": "Bật mí là mỗi khi cậu mở một app mới, tớ sẽ nhắn gửi một thông điệp bí mật đấy! 🤫 Let's go!",
    "Mình nhớ rồi nha! Đã đánh dấu ngày này rồi 🫡": "Tuyệt vời! Ngày hôm đó chắc chắn sẽ là một ngày siêu đáng nhớ của hai đứa mình! 🎉",
    "Ngày đặc biệt nên nhìn nổi bật nhất lịch luôn kìa!": "Hì hì, ngày của nhân vật chính mà, phải rực rỡ nhất chứ lị! 💖",
    "Ý tưởng này dễ thương thật sự luôn!": "Hihi cảm ơn cậu đã khen nha! Hãy viết những dòng tâm sự hoặc mục tiêu tuổi mới của cậu vào thư nhé! 📝",
    "Mình sẽ viết một điều ước thật tuyệt vời tại đây.": "Ước nguyện của cậu chắc chắn sẽ thành hiện thực thôi! Hãy viết ra thật nắn nót nha. ✨",
    "Kèo này duyệt luôn! Hứa là không say không về nhé!": "Ok chốt kèo nha! Rửa vợt Pickleball xong là thẳng tiến quán bia làm chầu mát lạnh thui! 🍻💃",
    "Nhìn vòi bia làm mình cũng thèm đi nhậu ghê!": "Haha, thế thì phải nhanh chóng hoàn thành buổi tập Pickleball để đi nạp 'vitamin bia' thui nào! 🍻",
    "Giao lưu luôn chứ sợ gì! Sắp xếp lịch sớm nha!": "Được nha! Để tớ luyện thêm cú vung vợt thật hiểm hóc rồi giao chiến với cậu! 🏓🔥",
    "Để mình đi tập luyện thêm rồi thách đấu sau nhé!": "Thế thì tớ đợi nè! Nhớ tập luyện chăm chỉ nhé, tớ không nương tay đâu đó nha! 😉",
    "Để mình chụp thử một bức xem thế nào!": "Cười thật tươi lên nha! Một bức ảnh lưu giữ nụ cười rạng rỡ của tuổi mới nè! 📸🥳",
    "Hay quá, ảnh chụp sẽ lưu ở đâu vậy bạn?": "Tất cả ảnh sẽ chui thẳng vào app Album kế bên nha, cậu sang đó là thấy liền! 🖼️",
    "Wow, ảnh lưu sắc nét thật sự!": "Hihi đúng vậy, ảnh kỷ niệm của cậu là phải lưu trữ ở chất lượng tốt nhất chứ! ❤️",
    "Mình chụp nhiều quá có bị đầy bộ nhớ không?": "Không lo đâu nha! Điện thoại ảo này có dung lượng vô hạn cho nụ cười của cậu mà! ☁️✨",
    "Nhạc nghe chill thật sự, đúng vibe sinh nhật luôn!": "Giai điệu này tớ lựa kỹ lắm á, vừa nhẹ nhàng vừa ấm áp đúng không nè? 📻🎶",
    "Vừa lướt máy vừa nghe nhạc thế này thích ghê.": "Hihi thế cậu cứ bật nhạc lên rồi lướt xem các app khác cho thêm phần thư giãn nhé! 🎧"
};

let unreadMessagesCount = 0;
let currentQuickReplies = [];

function playSynthesizer(freq = 440, duration = 0.1, type = 'sine', sweepEndFreq = null) {
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        if (sweepEndFreq) {
            osc.frequency.exponentialRampToValueAtTime(sweepEndFreq, audioCtx.currentTime + duration);
        }
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
    } catch (err) {
        console.log("Audio Context allowed on tap.");
    }
}

function updateTime() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const statusClock = document.getElementById('status-clock');
    const lockClock = document.getElementById('lock-clock');
    
    if (statusClock) statusClock.innerText = timeStr;
    if (lockClock) lockClock.innerText = timeStr;

    const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const dateStr = `${days[now.getDay()]} , ${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}`;
    const lockDate = document.getElementById('lock-date');
    if (lockDate) lockDate.innerText = dateStr.toUpperCase();
}
setInterval(updateTime, 1000);
updateTime();

function showPasscode() {
    playSynthesizer(600, 0.08);
    document.getElementById('phone-background').classList.add('blurred');
    document.getElementById('lock-screen').classList.add('lockscreen-fade-out');
    
    const passcodeScreen = document.getElementById('passcode-screen');
    passcodeScreen.classList.remove('translate-y-full');
    passcodeScreen.classList.add('translate-y-0');
}

function hidePasscode() {
    playSynthesizer(450, 0.08);
    document.getElementById('phone-background').classList.remove('blurred');
    document.getElementById('lock-screen').classList.remove('lockscreen-fade-out');
    
    const passcodeScreen = document.getElementById('passcode-screen');
    passcodeScreen.classList.remove('translate-y-0');
    passcodeScreen.classList.add('translate-y-full');
    resetDots();
}

function lockPhoneBack() {
    playSynthesizer(300, 0.1);
    stopMusic();
    document.getElementById('unlocked-screen').classList.add('hidden');
    document.getElementById('lock-screen').classList.remove('hidden');
    document.getElementById('lock-screen').classList.remove('lockscreen-fade-out');
    document.getElementById('phone-background').classList.remove('blurred');
    
    const passcodeScreen = document.getElementById('passcode-screen');
    passcodeScreen.classList.remove('translate-y-0');
    passcodeScreen.classList.add('translate-y-full');
    resetDots();
}

function pressKey(num) {
    if (enteredPin.length < 4) {
        enteredPin += num;
        playSynthesizer(520, 0.08);
        updateDots();
        if (enteredPin.length === 4) {
            setTimeout(checkPin, 300);
        }
    }
}

function deleteKey() {
    if (enteredPin.length > 0) {
        enteredPin = enteredPin.slice(0, -1);
        playSynthesizer(400, 0.08);
        updateDots();
    }
}

function updateDots() {
    for (let i = 1; i <= 4; i++) {
        const dot = document.getElementById(`dot-${i}`);
        if (dot) {
            if (i <= enteredPin.length) {
                dot.classList.add('bg-white', 'border-white');
                dot.classList.remove('border-zinc-500');
            } else {
                dot.classList.remove('bg-white', 'border-white');
                dot.classList.add('border-zinc-500');
            }
        }
    }
}

function resetDots() {
    enteredPin = "";
    updateDots();
    for (let i = 1; i <= 4; i++) {
        const dot = document.getElementById(`dot-${i}`);
        if (dot) {
            dot.classList.remove('bg-red-500', 'border-red-500');
        }
    }
}

function checkPin() {
    if (enteredPin === CORRECT_PIN) {
        playSynthesizer(880, 0.15, 'triangle');
        
        const passcodeScreen = document.getElementById('passcode-screen');
        passcodeScreen.classList.remove('translate-y-0');
        passcodeScreen.classList.add('translate-y-full');

        document.getElementById('lock-screen').classList.add('hidden');
        document.getElementById('unlocked-screen').classList.remove('hidden');
        
        renderPhotosGrid();
        renderDynamicCalendars();

        // Kích hoạt tin nhắn thông báo chúc mừng đăng nhập thành công
        triggerAutomatedMessage('login');

        if (typeof confetti === 'function') {
            try {
                confetti({
                    particleCount: 80,
                    spread: 60,
                    origin: { y: 0.8 },
                    colors: ['#a3e635', '#22c55e', '#3b82f6']
                });
            } catch (e) {
                console.log("Lỗi bắn pháo hoa chào mừng.", e);
            }
        }
    } else {
        playSynthesizer(220, 0.25, 'sawtooth');
        const dotsContainer = document.getElementById('dots-container');
        dotsContainer.classList.add('animate-shake');
        for (let i = 1; i <= 4; i++) {
            const dot = document.getElementById(`dot-${i}`);
            if (dot) {
                dot.classList.remove('bg-white');
                dot.classList.add('bg-red-500', 'border-red-500');
            }
        }
        setTimeout(() => {
            dotsContainer.classList.remove('animate-shake');
            resetDots();
        }, 500);
    }
}

let currentMessages = [];

window.syncChatData = function(messages) {
    currentMessages = messages.length > 0 ? messages : window.offlineMessages;
    renderDirectChatUI();
};

window.addLocalMessage = function(text, senderRole) {
    window.offlineMessages.push({
        sender: senderRole,
        text: text,
        timestamp: Date.now()
    });
    window.syncChatData(window.offlineMessages);
};

// Chức năng bắn lời chào tự động theo kịch bản ngữ cảnh
function triggerAutomatedMessage(scenarioKey) {
    const scenario = chatScenarios[scenarioKey];
    if (!scenario) return;

    setTimeout(() => {
        // Gửi lời chào từ "stranger" lên hệ thống
        window.sendRealtimeMessage(scenario.message, "stranger");
        
        // Nạp các câu trả lời nhanh tương ứng
        currentQuickReplies = scenario.replies;
        
        // Nếu người dùng không ở trong app nhắn tin thì bật cảnh báo
        const msgApp = document.getElementById('message-app');
        if (!msgApp || msgApp.classList.contains('hidden')) {
            unreadMessagesCount++;
            updateUnreadBadge();
            triggerDynamicIslandAlert("TIN NHẮN MỚI 💬");
        } else {
            renderDirectChatUI();
        }
    }, 1500);
}

function renderDirectChatUI() {
    const chatContainer = document.getElementById('chat-messages-container');
    const repliesContainer = document.getElementById('quick-replies-container');
    const inputContainer = document.getElementById('realtime-input-container');
    const statusIndicator = document.getElementById('chat-status-indicator');
    const partnerName = document.getElementById('chat-partner-name');

    if (!chatContainer) return;
    chatContainer.innerHTML = '';

    const isStranger = (window.currentRole === 'stranger');

    if (statusIndicator && partnerName) {
        statusIndicator.className = "w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse";
        partnerName.innerText = isStranger ? "MAI NGÂN 💬" : "NGƯỜI LẠ 💬";
    }

    currentMessages.forEach(msg => {
        const isMyMessage = (msg.sender === window.currentRole);
        const wrapper = document.createElement('div');
        wrapper.className = `flex flex-col max-w-[80%] ${isMyMessage ? 'self-end' : 'self-start'}`;

        const bubble = document.createElement('div');
        bubble.className = `p-3.5 rounded-2xl text-xs leading-relaxed font-medium transition-all ${
            isMyMessage 
            ? 'bg-emerald-600 text-white rounded-tr-none shadow-md shadow-emerald-600/10' 
            : 'bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-tl-none shadow-md'
        }`;
        bubble.innerText = msg.text;

        const timeStr = new Date(msg.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        const timeLabel = document.createElement('span');
        timeLabel.className = `text-[8px] text-zinc-500 mt-1 ${isMyMessage ? 'self-end pr-1' : 'self-start pl-1'}`;
        timeLabel.innerText = timeStr;

        wrapper.appendChild(bubble);
        wrapper.appendChild(timeLabel);
        chatContainer.appendChild(wrapper);
    });

    setTimeout(() => {
        chatContainer.scrollTop = chatContainer.scrollHeight;
    }, 50);

    // Hiển thị lựa chọn câu trả lời nhanh khi có cấu hình sẵn
    if (!isStranger && currentQuickReplies && currentQuickReplies.length > 0) {
        repliesContainer.classList.remove('hidden');
        inputContainer.classList.add('hidden');
        repliesContainer.innerHTML = '';

        currentQuickReplies.forEach(reply => {
            const btn = document.createElement('button');
            btn.className = "w-full text-left bg-zinc-900/50 hover:bg-emerald-600 hover:text-white border border-zinc-800 hover:border-emerald-500 p-2.5 rounded-xl text-[11px] text-zinc-300 font-bold transition-all duration-200 shadow-sm active:scale-95";
            btn.innerText = reply.text;
            btn.onclick = () => selectQuickReply(reply.text);
            repliesContainer.appendChild(btn);
        });
    } else {
        repliesContainer.classList.add('hidden');
        inputContainer.classList.remove('hidden');
    }
}

async function selectQuickReply(text) {
    playSynthesizer(600, 0.08, 'sine');
    
    // 1. Gửi phản hồi của bạn lên màn hình
    await window.sendRealtimeMessage(text, "friend");
    
    // Xóa các lựa chọn nhanh vừa nhấp
    currentQuickReplies = [];
    renderDirectChatUI();

    // 2. Kích hoạt phản hồi tự động tương ứng sau 1.2 giây
    const botReply = chatbotResponses[text];
    if (botReply) {
        setTimeout(async () => {
            await window.sendRealtimeMessage(botReply, "stranger");
            
            const msgApp = document.getElementById('message-app');
            if (!msgApp || msgApp.classList.contains('hidden')) {
                unreadMessagesCount++;
                updateUnreadBadge();
                triggerDynamicIslandAlert("TIN NHẮN MỚI 💬");
            }
        }, 1200);
    }
}

async function sendDirectChatMessage() {
    const input = document.getElementById('chat-text-input');
    if (!input || !input.value.trim()) return;

    const text = input.value.trim();
    input.value = '';

    playSynthesizer(700, 0.08, 'triangle');
    await window.sendRealtimeMessage(text, window.currentRole);
}

function renderDynamicCalendars() {
    const today = new Date();
    const currentDay = today.getDate();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();

    const iconDay = document.getElementById('icon-calendar-day');
    const iconMonth = document.getElementById('icon-calendar-month');
    if (iconDay) iconDay.innerText = currentDay;
    if (iconMonth) iconMonth.innerText = `T.${currentMonth + 1}`;

    renderCalendarGrid('calendar-days-grid', currentMonth, currentYear, true);
    const widgetMonthLabel = document.getElementById('widget-month-label');
    const widgetYearLabel = document.getElementById('widget-year-label');
    if (widgetMonthLabel) widgetMonthLabel.innerText = `THÁNG ${currentMonth + 1}`;
    if (widgetYearLabel) widgetYearLabel.innerText = currentYear;

    renderCalendarGrid('app-calendar-grid', viewMonth, viewYear, false);
    const appTitle = document.getElementById('calendar-app-title');
    if (appTitle) appTitle.innerText = `THÁNG ${viewMonth + 1}, ${viewYear}`;
}

function renderCalendarGrid(containerId, month, year, isWidget = false) {
    const grid = document.getElementById(containerId);
    if (!grid) return;
    grid.innerHTML = '';

    const today = new Date();
    const firstDayOfMonth = new Date(year, month, 1);
    const startDay = firstDayOfMonth.getDay(); 
    
    const startOffset = startDay === 0 ? 6 : startDay - 1;
    const totalDays = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < startOffset; i++) {
        const emptyCell = document.createElement('span');
        emptyCell.className = "text-transparent pointer-events-none select-none";
        emptyCell.innerText = "•";
        grid.appendChild(emptyCell);
    }

    for (let day = 1; day <= totalDays; day++) {
        const cell = document.createElement('span');

        if (isWidget) {
            cell.className = "relative flex items-center justify-center w-[13px] h-[13px] mx-auto rounded-full font-bold text-zinc-400 text-[6px] transition-all cursor-pointer hover:bg-white/10";
            cell.innerText = day;

            if (month === 9 && day === 10) {
                cell.className = "relative flex items-center justify-center w-[14px] h-[14px] mx-auto rounded-full font-black text-white special-day-glow animate-pulse cursor-pointer scale-110";
                const heartDot = document.createElement('span');
                heartDot.className = "absolute -bottom-[3.5px] text-[4px] text-pink-300 font-normal";
                heartDot.innerHTML = "❤";
                cell.appendChild(heartDot);
                
                cell.onclick = (e) => {
                    e.stopPropagation();
                    viewMonth = 9; 
                    viewYear = year;
                    openApp('calendar-app');
                    triggerOctober10Celebration();
                };
            }
            else if (day === today.getDate() && month === today.getMonth() && year === today.getFullYear()) {
                cell.className = "relative flex items-center justify-center w-[14px] h-[14px] mx-auto rounded-full font-black text-white bg-indigo-500 border border-indigo-400 cursor-pointer scale-110 shadow-lg shadow-indigo-500/20";
            } else {
                cell.onclick = (e) => {
                    e.stopPropagation();
                    viewMonth = month;
                    viewYear = year;
                    openApp('calendar-app');
                }
            }
        } else {
            cell.className = "relative flex items-center justify-center w-[28px] h-[28px] mx-auto rounded-full font-bold text-zinc-400 hover:bg-white/5 cursor-pointer transition-all text-xs";
            cell.innerText = day;

            if (month === 9 && day === 10) {
                cell.className = "relative flex items-center justify-center w-[30px] h-[30px] mx-auto rounded-full font-black text-white special-day-glow animate-pulse cursor-pointer scale-115";
                const heartDot = document.createElement('span');
                heartDot.className = "absolute -bottom-[6px] text-[6px] text-pink-200";
                heartDot.innerHTML = "❤";
                cell.appendChild(heartDot);
                
                cell.onclick = (e) => {
                    e.stopPropagation();
                    triggerOctober10Celebration();
                };
            }
            else if (day === today.getDate() && month === today.getMonth() && year === today.getFullYear()) {
                cell.className = "relative flex items-center justify-center w-[28px] h-[28px] mx-auto rounded-full font-black text-white bg-indigo-600 border border-indigo-500 cursor-pointer scale-110 shadow-lg shadow-indigo-500/30";
                cell.onclick = () => {
                    playSynthesizer(500, 0.05);
                    const eventBox = document.getElementById('calendar-event-box');
                    if (eventBox) eventBox.classList.add('hidden');
                };
            } else {
                cell.onclick = () => {
                    playSynthesizer(400, 0.05);
                    const eventBox = document.getElementById('calendar-event-box');
                    if (eventBox) eventBox.classList.add('hidden');
                };
            }
        }

        grid.appendChild(cell);
    }
}

function navigateMonth(direction) {
    playSynthesizer(500, 0.05);
    viewMonth += direction;
    if (viewMonth > 11) {
        viewMonth = 0;
        viewYear++;
    } else if (viewMonth < 0) {
        viewMonth = 11;
        viewYear--;
    }
    renderDynamicCalendars();
}

function triggerOctober10Celebration() {
    playSynthesizer(880, 0.25, 'triangle');
    
    if (typeof confetti === 'function') {
        try {
            confetti({
                particleCount: 80,
                spread: 60,
                origin: { y: 0.6 },
                colors: ['#ec4899', '#f43f5e', '#ffffff']
            });
        } catch (e) {
            console.log(e);
        }
    }

    const eventBox = document.getElementById('calendar-event-box');
    if (eventBox) {
        eventBox.classList.remove('hidden');
    }

    const islandText = document.getElementById('island-text');
    if (islandText) {
        islandText.innerText = "SINH NHẬT MN 🎂";
        islandText.className = "text-[9px] text-pink-400 font-extrabold tracking-widest animate-bounce";
        setTimeout(() => {
            islandText.innerText = "IPHONE";
            islandText.className = "text-[9px] text-zinc-500 font-bold tracking-widest";
        }, 4000);
    }
}

function openApp(appId) {
    playSynthesizer(650, 0.08, 'triangle');
    const targetApp = document.getElementById(appId);
    if (targetApp) {
        targetApp.classList.remove('hidden');
        targetApp.style.animation = 'fadeIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards';
    }
    
    if (appId === 'camera-app') {
        startCameraStream();
    } else if (appId === 'photos-app') {
        renderPhotosGrid();
    } else if (appId === 'calendar-app') {
        renderDynamicCalendars();
    } else if (appId === 'message-app') {
        unreadMessagesCount = 0;
        updateUnreadBadge();
        renderDirectChatUI();
    }

    const appNames = {
        'camera-app': 'MÁY ẢNH',
        'message-app': 'TIN NHẮN',
        'music-app': 'ÂM NHẠC',
        'letter-app': 'BỨC THƯ',
        'beer-app': 'BIA HƠI',
        'pickleball-app': 'PICKLEBALL',
        'photos-app': 'THƯ VIỆN',
        'calendar-app': 'LỊCH HỆ THỐNG'
    };
    const islandText = document.getElementById('island-text');
    if (islandText) {
        islandText.innerText = appNames[appId] || 'IPHONE';
        islandText.classList.add('text-lime-400');
    }

    // GỬI LỜI CHÀO TỰ ĐỘNG THEO NGỮ CẢNH KHI MỞ BẤT KỲ APP NÀO
    if (window.currentRole === 'friend') {
        if (appId === 'calendar-app') triggerAutomatedMessage('calendar');
        else if (appId === 'letter-app') triggerAutomatedMessage('letter');
        else if (appId === 'beer-app') triggerAutomatedMessage('beer');
        else if (appId === 'pickleball-app') triggerAutomatedMessage('pickleball');
        else if (appId === 'camera-app') triggerAutomatedMessage('camera');
        else if (appId === 'photos-app') triggerAutomatedMessage('photos');
        else if (appId === 'music-app') triggerAutomatedMessage('music');
    }
}

function closeApp(appId) {
    playSynthesizer(500, 0.08, 'sine');
    const targetApp = document.getElementById(appId);
    if (targetApp) {
        targetApp.style.animation = 'none';
        targetApp.classList.add('hidden');
    }
    
    if (appId === 'camera-app') {
        stopCameraStream();
    }

    const islandText = document.getElementById('island-text');
    if (islandText) {
        islandText.innerText = "IPHONE";
        islandText.classList.remove('text-lime-400');
    }
}

function updateUnreadBadge() {
    const badge = document.getElementById('unread-messages-badge');
    if (badge) {
        if (unreadMessagesCount > 0) {
            badge.innerText = unreadMessagesCount;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }
}

function triggerDynamicIslandAlert(text) {
    const island = document.getElementById('dynamic-island');
    const islandText = document.getElementById('island-text');
    if (!island || !islandText) return;

    playSynthesizer(987.77, 0.15, 'sine');
    
    island.classList.remove('w-28');
    island.classList.add('w-48', 'bg-emerald-950', 'border-emerald-500/20');
    islandText.innerText = text;
    islandText.className = "text-[9px] text-emerald-400 font-extrabold tracking-widest animate-pulse";

    setTimeout(() => {
        island.classList.remove('w-48', 'bg-emerald-950', 'border-emerald-500/20');
        island.classList.add('w-28');
        islandText.innerText = "IPHONE";
        islandText.className = "text-[9px] text-zinc-500 font-bold tracking-widest";
    }, 3000);
}

function handleHomeBar() {
    playSynthesizer(400, 0.08, 'sine');
    const apps = [
        'calendar-app', 'letter-app', 'beer-app', 'pickleball-app', 
        'message-app', 'camera-app', 'photos-app', 'music-app'
    ];
    
    let closedAny = false;
    apps.forEach(appId => {
        const app = document.getElementById(appId);
        if (app && !app.classList.contains('hidden')) {
            closeApp(appId);
            closedAny = true;
        }
    });

    if (!closedAny) {
        lockPhoneBack();
    }
}

let cameraStream = null;
let useFrontCamera = true; 

async function startCameraStream() {
    const video = document.getElementById('camera-video');
    const placeholder = document.getElementById('camera-placeholder');
    if (!video) return;

    try {
        if (cameraStream) {
            stopCameraStream();
        }

        const constraints = {
            video: {
                facingMode: useFrontCamera ? "user" : "environment",
                width: { ideal: 640 },
                height: { ideal: 480 }
            },
            audio: false
        };

        cameraStream = await navigator.mediaDevices.getUserMedia(constraints);
        video.srcObject = cameraStream;
        video.classList.remove('hidden');
        if (placeholder) placeholder.classList.add('hidden');
    } catch (err) {
        console.warn("Không thể mở webcam thực tế. Chuyển sang mô phỏng.", err);
        video.classList.add('hidden');
        if (placeholder) placeholder.classList.remove('hidden');
    }
}

function stopCameraStream() {
    const video = document.getElementById('camera-video');
    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
    }
    if (video) {
        video.srcObject = null;
    }
}

function switchCameraFacingMode() {
    playSynthesizer(550, 0.08);
    useFrontCamera = !useFrontCamera;
    startCameraStream();
}

async function takeSnapshot() {
    const video = document.getElementById('camera-video');
    const flash = document.getElementById('camera-flash-screen');
    const canvas = document.createElement('canvas');
    let base64Photo = "";
    
    if (flash) {
        flash.style.opacity = '1';
        playSynthesizer(1000, 0.05, 'triangle');
        setTimeout(() => {
            flash.style.opacity = '0';
        }, 100);
    }

    if (cameraStream && video && video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = 480;
        canvas.height = 640;
        const ctx = canvas.getContext('2d');
        
        if (useFrontCamera) {
            ctx.translate(canvas.width, 0);
            ctx.scale(-1, 1);
        }
        
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        base64Photo = canvas.toDataURL('image/jpeg', 0.7);
    } else {
        const randomID = Math.floor(Math.random() * 1000);
        base64Photo = `https://picsum.photos/seed/${randomID}/400/600`;
    }

    savedPhotos.unshift(base64Photo);
    localStorage.setItem('smartphone_captured_photos', JSON.stringify(savedPhotos));
    
    updateGalleryPreview();
    renderPhotosGrid();

    if (typeof confetti === 'function') {
        try {
            confetti({
                particleCount: 30,
                spread: 40,
                origin: { y: 0.8 }
            });
        } catch (e) {
            console.log(e);
        }
    }
}

function updateGalleryPreview() {
    const preview = document.getElementById('gallery-preview');
    if (preview && savedPhotos.length > 0) {
        preview.src = savedPhotos[0];
    }
}

function renderPhotosGrid() {
    const grid = document.getElementById('photos-grid-container');
    if (!grid) return;

    grid.innerHTML = '';
    updateGalleryPreview();

    if (savedPhotos.length === 0) {
        grid.innerHTML = `
            <div class="col-span-3 py-16 text-center text-zinc-600">
                <i class="fa-solid fa-folder-open text-3xl mb-2 block"></i>
                <span class="text-[10px] uppercase tracking-wider">Album trống rỗng</span>
            </div>
        `;
        return;
    }

    savedPhotos.forEach((photoUrl, idx) => {
        const item = document.createElement('div');
        item.className = "aspect-square rounded-xl overflow-hidden bg-zinc-900 border border-white/5 relative cursor-pointer hover:scale-95 transition-all";
        item.innerHTML = `<img src="${photoUrl}" class="w-full h-full object-cover">`;
        item.onclick = () => openFullPhoto(photoUrl);
        grid.appendChild(item);
    });
}

let currentZoom = 1;
function openFullPhoto(url) {
    playSynthesizer(600, 0.08, 'triangle');
    const modal = document.getElementById('photo-viewer-modal');
    const img = document.getElementById('viewer-image');
    
    if (modal && img) {
        img.src = url;
        currentZoom = 1;
        img.style.transform = `scale(${currentZoom})`;
        document.getElementById('zoom-indicator').innerText = '100%';
        modal.classList.remove('hidden');
    }
}

function closeFullPhoto() {
    playSynthesizer(400, 0.08);
    const modal = document.getElementById('photo-viewer-modal');
    if (modal) modal.classList.add('hidden');
}

function changeZoomFactor(factor) {
    playSynthesizer(500, 0.05);
    const img = document.getElementById('viewer-image');
    if (!img) return;

    currentZoom += factor;
    if (currentZoom < 0.5) currentZoom = 0.5;
    if (currentZoom > 3) currentZoom = 3;

    img.style.transform = `scale(${currentZoom})`;
    document.getElementById('zoom-indicator').innerText = `${Math.round(currentZoom * 100)}%`;
}

function clearAllCapturedPhotos() {
    playSynthesizer(300, 0.15, 'sawtooth');
    savedPhotos = [];
    localStorage.removeItem('smartphone_captured_photos');
    renderPhotosGrid();
}

function toggleMusicPlayer() {
    const icon = document.getElementById('music-play-icon');
    const vinyl = document.getElementById('music-vinyl');
    
    if (isMusicPlaying) {
        stopMusic();
        if (icon) icon.className = "fas fa-play text-lg ml-0.5";
        if (vinyl) vinyl.classList.remove('animate-spin-slow');
    } else {
        startMusic();
        if (icon) icon.className = "fas fa-pause text-lg";
        if (vinyl) vinyl.classList.add('animate-spin-slow');
    }
}

function startMusic() {
    playSynthesizer(523.25, 0.1, 'sine');
    isMusicPlaying = true;
    
    let duration = 45; 
    let elapsed = 0;
    const progress = document.getElementById('music-progress');
    const curTime = document.getElementById('music-current-time');

    if (musicProgressInterval) clearInterval(musicProgressInterval);

    musicProgressInterval = setInterval(() => {
        elapsed++;
        if (elapsed > duration) {
            elapsed = 0;
        }
        
        if (progress) progress.style.width = `${(elapsed / duration) * 100}%`;
        if (curTime) {
            const min = Math.floor(elapsed / 60);
            const sec = elapsed % 60;
            curTime.innerText = `${min}:${String(sec).padStart(2, '0')}`;
        }

        if (elapsed % 2 === 0) {
            const notes = [261.63, 293.66, 329.63, 349.23, 392.00, 440.00];
            const randomNote = notes[Math.floor(Math.random() * notes.length)];
            playSynthesizer(randomNote, 0.4, 'triangle');
        }
    }, 1000);
}

function stopMusic() {
    isMusicPlaying = false;
    if (musicProgressInterval) {
        clearInterval(musicProgressInterval);
        musicProgressInterval = null;
    }
}

window.showPasscode = showPasscode;
window.hidePasscode = hidePasscode;
window.lockPhoneBack = lockPhoneBack;
window.pressKey = pressKey;
window.deleteKey = deleteKey;
window.openApp = openApp;
window.closeApp = closeApp;
window.navigateMonth = navigateMonth;
window.triggerOctober10Celebration = triggerOctober10Celebration;
window.handleHomeBar = handleHomeBar;
window.switchCameraFacingMode = switchCameraFacingMode;
window.takeSnapshot = takeSnapshot;
window.openFullPhoto = openFullPhoto;
window.closeFullPhoto = closeFullPhoto;
window.changeZoomFactor = changeZoomFactor;
window.clearAllCapturedPhotos = clearAllCapturedPhotos;
window.toggleMusicPlayer = toggleMusicPlayer;
window.sendDirectChatMessage = sendDirectChatMessage;
window.selectQuickReply = selectQuickReply;

async function initFirebaseAuthAndChat() {
    if (!auth || !db) {
        setupChatFallback();
        return;
    }

    try {
        if (initialAuthToken) {
            await signInWithCustomToken(auth, initialAuthToken);
        } else {
            await signInAnonymously(auth);
        }
        
        onAuthStateChanged(auth, (user) => {
            if (user) {
                listenToRealtimeChat();
            } else {
                setupChatFallback();
            }
        });
    } catch (err) {
        setupChatFallback();
    }
}

function listenToRealtimeChat() {
    const chatRef = collection(db, 'artifacts', appId, 'public', 'data', 'chat_messages');
    
    onSnapshot(chatRef, (snapshot) => {
        let messages = [];
        snapshot.forEach((doc) => {
            messages.push({ id: doc.id, ...doc.data() });
        });

        messages.sort((a, b) => a.timestamp - b.timestamp);
        window.syncChatData(messages);
    }, (error) => {
        console.error("Lỗi đồng bộ tin nhắn:", error);
        setupChatFallback();
    });
}

window.sendRealtimeMessage = async function(text, senderRole) {
    if (!auth || !auth.currentUser || !db) {
        window.addLocalMessage(text, senderRole);
        return;
    }

    try {
        const chatRef = collection(db, 'artifacts', appId, 'public', 'data', 'chat_messages');
        await addDoc(chatRef, {
            sender: senderRole,
            text: text,
            timestamp: Date.now()
        });
    } catch (e) {
        window.addLocalMessage(text, senderRole);
    }
};

function setupChatFallback() {
    window.syncChatData(window.offlineMessages || []);
}

window.addEventListener('DOMContentLoaded', () => {
    initFirebaseAuthAndChat();
    updateGalleryPreview();
});