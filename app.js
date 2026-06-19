/* ============================================================
   PKU Lecture Hub - 前端应用逻辑
   ============================================================
   这个文件负责：
   1. 加载讲座数据（从 data.js 读取）
   2. 渲染卡片列表到页面上
   3. 处理筛选（学科/来源/日期）和搜索
   4. 点击卡片弹出详情弹窗
   5. Tab 切换（全部/预告/回顾）
   
   整体思路：数据 → 过滤 → 渲染
   每次筛选条件变化，都重新过滤数据并重新渲染卡片
   ============================================================ */

// ===== 全局变量 =====
let allLectures = [];        // 所有讲座数据（从data.js加载后不再修改）
let currentFilters = {       // 当前筛选状态
    type: 'all',             // all / 预告 / 回顾
    category: '',            // 空字符串=全部 / 具体学科名
    source: '',              // 空字符串=全部 / 具体来源名
    dateRange: 'all',        // all / week / month / quarter / semester
    search: ''               // 搜索关键词
};

/* ============================================================
   1. 学科分类映射
   ============================================================
   原始数据中 category 字段非常细碎（如"西方艺术史，德语语言文学"），
   我们把它们归并到更大的学科类别，方便用户筛选。
   
   规则：物理、地空、数学的类别直接保留；人文学部和文研院的
   细碎类别统一归入"人文社科"。
   ============================================================ */

// 学科大类映射：把细碎分类归并到4个大类
// 物理 = 量子材料、理论物理、光学、凝聚态物理、天体物理、大气与海洋科学、技术物理
// 数学 = 数学杰出讲座、数学学院讲座
// 地球与空间科学 = 地球与空间科学（单独保留）
// 人文社科 = 人文学部和文研院的所有细碎分类
const CATEGORY_MAP = {
    '量子材料': '物理', '理论物理': '物理', '光学': '物理',
    '凝聚态物理': '物理', '天体物理': '物理',
    '大气与海洋科学': '物理', '技术物理': '物理',
    '数学杰出讲座': '数学', '数学学院讲座': '数学',
    '地球与空间科学': '地球与空间科学'
};

function mapCategory(rawCategory) {
    if (!rawCategory || !rawCategory.trim()) return '人文社科';
    return CATEGORY_MAP[rawCategory] || '人文社科';
}

/* ============================================================
   2. 日期解析与筛选
   ============================================================
   time 字段格式不统一，有"2025年10月24日"和"2026-06-12"两种。
   这里用正则提取年月日，返回 Date 对象用于日期范围比较。
   ============================================================ */
function parseLectureDate(timeStr) {
    if (!timeStr) return null;
    // 尝试匹配 "2025年10月24日" 格式
    let m = timeStr.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    // 尝试匹配 "2026-06-12" 格式
    m = timeStr.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    return null;
}

// 判断某条讲座是否在选定的日期范围内
function isInDateRange(lecture, range) {
    if (range === 'all') return true;
    const date = parseLectureDate(lecture.time);
    if (!date) return range === 'all';  // 解析不了的默认显示
    
    const now = new Date();
    const daysAgo = (now - date) / (1000 * 60 * 60 * 24);  // 距今天数
    const daysFuture = -daysAgo;  // 未来天数（正=未来）
    
    // 本学期 = 2026年2月15日之后
    const semesterStart = new Date(2026, 1, 15);
    
    switch (range) {
        case 'week':    return Math.abs(daysAgo) <= 7;           // 近一周（含未来）
        case 'month':   return Math.abs(daysAgo) <= 30;          // 近一月
        case 'quarter': return Math.abs(daysAgo) <= 90;          // 近三月
        case 'semester': return date >= semesterStart;           // 本学期
        default: return true;
    }
}

/* ============================================================
   来源颜色映射
   ============================================================
   不同来源的卡片用不同的淡色背景和左边框颜色区分。
   颜色都很浅，不影响阅读，只是让用户一眼能看出来源差异。
   ============================================================ */
const SOURCE_CLASS_MAP = {
    '北大人文学部': 'src-human',
    '北京大学文研院': 'src-iacs',
    '北京大学物理学院': 'src-phys',
    '北京大学地空学院': 'src-ess',
    '北京大学数学学院': 'src-math'
};

function getSourceClass(source) {
    return SOURCE_CLASS_MAP[source] || 'src-default';
}

/* ============================================================
   3. SVG 图标（内联，不需要外部图标库）
   ============================================================ */
const ICONS = {
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    person: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    location: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    building: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4"/></svg>',
    tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>'
};

/* ============================================================
   4. 卡片渲染
   ============================================================
   把一条讲座数据变成一段 HTML 卡片。
   每张卡片包含：标题、时间、主讲人、地点、摘要、标签。
   ============================================================ */
function createCard(lecture) {
    const cat = mapCategory(lecture.category);
    const srcClass = getSourceClass(lecture.source);
    const card = document.createElement('div');
    card.className = `lecture-card type-${lecture.type} ${srcClass}`;
    card.onclick = () => openModal(lecture);
    
    // 地点（可能为空）
    const locHtml = lecture.location
        ? `<div class="meta-item">${ICONS.location}<span>${escapeHtml(lecture.location)}</span></div>`
        : '';
    
    card.innerHTML = `
        <div class="card-title">${escapeHtml(lecture.title)}</div>
        <div class="card-meta">
            <div class="meta-item">${ICONS.clock}<span>${escapeHtml(lecture.time)}</span></div>
            <div class="meta-item">${ICONS.person}<span>${escapeHtml(lecture.speaker)}</span></div>
            ${locHtml}
        </div>
        <div class="card-desc">${escapeHtml(lecture.description)}</div>
        <div class="card-tags">
            <span class="tag tag-cat">${escapeHtml(cat)}</span>
            <span class="tag tag-src">${escapeHtml(lecture.source)}</span>
            <span class="tag tag-type ${lecture.type}">${escapeHtml(lecture.type)}</span>
        </div>
    `;
    return card;
}

/* ============================================================
   5. 详情弹窗渲染
   ============================================================
   点击卡片后，弹出一个大窗口显示完整信息。
   ============================================================ */
function openModal(lecture) {
    const modalBody = document.getElementById('modalBody');
    const cat = mapCategory(lecture.category);
    
    // 逐项构建弹窗内容
    const metaItems = [
        { icon: ICONS.clock,    label: '时间', value: lecture.time },
        { icon: ICONS.person,   label: '主讲人', value: lecture.speaker },
        { icon: ICONS.location, label: '地点', value: lecture.location },
        { icon: ICONS.building, label: '来源', value: lecture.source },
        { icon: ICONS.tag,      label: '学科', value: cat },
        { icon: ICONS.globe,    label: '语言', value: lecture.language }
    ].filter(item => item.value && item.value.trim());  // 过滤掉空值
    
    const metaHtml = metaItems.map(item => `
        <div class="modal-meta-item">
            <span class="meta-icon">${item.icon}</span>
            <span class="meta-label">${item.label}：</span>
            <span class="meta-value">${escapeHtml(item.value)}</span>
        </div>
    `).join('');
    
    // 海报图片（如果有）
    const posterHtml = lecture.poster_url
        ? `<img class="modal-poster" src="${escapeHtml(lecture.poster_url)}" alt="讲座海报" onerror="this.style.display='none'">`
        : '';
    
    // 原文链接
    const linkHtml = lecture.detail_url
        ? `<a class="modal-link" href="${escapeHtml(lecture.detail_url)}" target="_blank" rel="noopener">${ICONS.link}查看原文</a>`
        : '';
    
    modalBody.innerHTML = `
        <div class="modal-title">${escapeHtml(lecture.title)}</div>
        <div class="modal-meta">${metaHtml}</div>
        ${posterHtml}
        <div class="modal-section-title">📋 内容摘要</div>
        <div class="modal-desc">${escapeHtml(lecture.description) || '暂无摘要'}</div>
        <div class="modal-tags">
            <span class="tag tag-cat">${escapeHtml(cat)}</span>
            <span class="tag tag-src">${escapeHtml(lecture.source)}</span>
            <span class="tag tag-type ${lecture.type}">${escapeHtml(lecture.type)}</span>
        </div>
        ${linkHtml}
    `;
    
    document.getElementById('modalOverlay').classList.add('show');
    document.body.style.overflow = 'hidden';  // 防止背景滚动
}

function closeModal() {
    document.getElementById('modalOverlay').classList.remove('show');
    document.body.style.overflow = '';
}

/* ============================================================
   6. 核心筛选逻辑
   ============================================================
   按当前所有筛选条件过滤讲座数据，返回符合条件的数组。
   所有条件之间是"且"关系（交集）。
   ============================================================ */
function getFilteredLectures() {
    return allLectures.filter(lecture => {
        // ① Tab 类型筛选
        if (currentFilters.type !== 'all' && lecture.type !== currentFilters.type) return false;
        
        // ② 学科分类筛选
        if (currentFilters.category) {
            if (mapCategory(lecture.category) !== currentFilters.category) return false;
        }
        
        // ③ 学院来源筛选
        if (currentFilters.source && lecture.source !== currentFilters.source) return false;
        
        // ④ 日期范围筛选
        if (!isInDateRange(lecture, currentFilters.dateRange)) return false;
        
        // ⑤ 关键词搜索（在标题、主讲人、摘要中搜索）
        if (currentFilters.search) {
            const keyword = currentFilters.search.toLowerCase();
            const haystack = (
                lecture.title + ' ' + lecture.speaker + ' ' + lecture.description
            ).toLowerCase();
            if (!haystack.includes(keyword)) return false;
        }
        
        return true;
    });
}

/* ============================================================
   7. 渲染主流程
   ============================================================
   每次筛选条件变化 → 重新过滤 → 清空旧卡片 → 渲染新卡片
   ============================================================ */
function render() {
    const filtered = getFilteredLectures();
    const grid = document.getElementById('cardGrid');
    const emptyState = document.getElementById('emptyState');
    const resultCount = document.getElementById('resultCount');
    
    // 清空旧内容
    grid.innerHTML = '';
    
    if (filtered.length === 0) {
        emptyState.style.display = 'block';
        resultCount.innerHTML = '未找到匹配的讲座';
    } else {
        emptyState.style.display = 'none';
        resultCount.innerHTML = `共找到 <strong>${filtered.length}</strong> 场讲座`;
        
        // 逐条创建卡片并添加到网格
        filtered.forEach(lecture => {
            grid.appendChild(createCard(lecture));
        });
    }
}

/* ============================================================
   8. 初始化筛选选项
   ============================================================
   从数据中提取所有学科分类和学院来源，
   动态填充到两个下拉菜单里。
   ============================================================ */
function initFilterOptions() {
    // 收集所有学科分类（去重）
    const categories = [...new Set(allLectures.map(l => mapCategory(l.category)))].sort();
    const catSelect = document.getElementById('filterCategory');
    categories.forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        catSelect.appendChild(opt);
    });
    
    // 收集所有学院来源（去重）
    const sources = [...new Set(allLectures.map(l => l.source))].sort();
    const srcSelect = document.getElementById('filterSource');
    sources.forEach(src => {
        const opt = document.createElement('option');
        opt.value = src;
        opt.textContent = src;
        srcSelect.appendChild(opt);
    });
}

/* ============================================================
   9. 更新 Tab 计数
   ============================================================ */
function updateTabCounts() {
    document.getElementById('countAll').textContent = allLectures.length;
    document.getElementById('countUpcoming').textContent =
        allLectures.filter(l => l.type === '预告').length;
    document.getElementById('countPast').textContent =
        allLectures.filter(l => l.type === '回顾').length;
}

/* ============================================================
   10. 事件绑定
   ============================================================ */
function bindEvents() {
    // --- Tab 切换 ---
    document.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentFilters.type = tab.dataset.type;
            render();
        });
    });
    
    // --- 学科筛选 ---
    document.getElementById('filterCategory').addEventListener('change', e => {
        currentFilters.category = e.target.value;
        render();
    });
    
    // --- 来源筛选 ---
    document.getElementById('filterSource').addEventListener('change', e => {
        currentFilters.source = e.target.value;
        render();
    });
    
    // --- 日期范围筛选 ---
    document.querySelectorAll('.date-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            document.querySelectorAll('.date-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            currentFilters.dateRange = pill.dataset.range;
            render();
        });
    });
    
    // --- 搜索框（输入时实时搜索，加防抖避免频繁渲染） ---
    let searchTimer = null;
    document.getElementById('searchInput').addEventListener('input', e => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            currentFilters.search = e.target.value.trim();
            render();
        }, 200);  // 200ms 防抖：用户停止输入200ms后才搜索
    });
    
    // --- 重置按钮 ---
    document.getElementById('resetBtn').addEventListener('click', resetAll);
    
    // --- 弹窗关闭 ---
    document.getElementById('modalClose').addEventListener('click', closeModal);
    document.getElementById('modalOverlay').addEventListener('click', e => {
        if (e.target.id === 'modalOverlay') closeModal();  // 点击遮罩关闭
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeModal();  // ESC 关闭弹窗
    });
    
    // --- 滚动效果 ---
    const header = document.getElementById('header');
    const backToTop = document.getElementById('backToTop');
    window.addEventListener('scroll', () => {
        header.classList.toggle('scrolled', window.scrollY > 10);
        backToTop.classList.toggle('show', window.scrollY > 400);
    });
    backToTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
}

/* ============================================================
   11. 重置所有筛选
   ============================================================ */
function resetAll() {
    currentFilters = { type: 'all', category: '', source: '', dateRange: 'all', search: '' };
    
    // 重置 UI 状态
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelector('.tab[data-type="all"]').classList.add('active');
    document.getElementById('filterCategory').value = '';
    document.getElementById('filterSource').value = '';
    document.getElementById('searchInput').value = '';
    document.querySelectorAll('.date-pill').forEach(p => p.classList.remove('active'));
    document.querySelector('.date-pill[data-range="all"]').classList.add('active');
    
    render();
}

/* ============================================================
   12. 工具函数
   ============================================================ */
// HTML 转义：防止特殊字符破坏页面结构
function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/* ============================================================
   词云生成
   ============================================================
   在 hero banner 上渲染学术关键词词云。
   词语散布在banner边缘，中心留给slogan。
   ============================================================ */
function generateWordCloud() {
    const container = document.getElementById('heroWordcloud');
    if (!container) return;

    // 北大各院系口号词云
    // 字号分5档：大/中大/中/中小/小，透明度随之递减
    // 位置散布在banner四周边缘，中心留给slogan文字
    const words = [
        // ===== 大字：北大精神核心 =====
        { text: '一塔湖图', x: 2, y: 6, size: 22, op: 0.13, rot: -3 },
        { text: '兼容并包', x: 82, y: 5, size: 20, op: 0.12, rot: 2 },
        { text: '爱国关天下', x: 40, y: 88, size: 18, op: 0.11, rot: 0 },

        // ===== 中大字：院系精神口号（精选短句） =====
        { text: '守正创新', x: 1, y: 38, size: 15, op: 0.11, rot: -5 },
        { text: '经世济民', x: 88, y: 35, size: 15, op: 0.11, rot: 3 },
        { text: '脚踏实地', x: 68, y: 82, size: 14, op: 0.10, rot: -2 },
        { text: '仰望星空', x: 82, y: 82, size: 14, op: 0.10, rot: 3 },
        { text: '格物穷理', x: 0, y: 70, size: 14, op: 0.10, rot: 0 },
        { text: '融汇中西', x: 90, y: 60, size: 14, op: 0.10, rot: 0 },
        { text: '明德为公', x: 4, y: 84, size: 13, op: 0.09, rot: -4 },
        { text: '商学求道', x: 92, y: 72, size: 13, op: 0.09, rot: 5 },

        // ===== 中字：各院系代表口号 =====
        { text: '执我手铲', x: 16, y: 14, size: 13, op: 0.10, rot: 6 },
        { text: '爱我华夏', x: 30, y: 10, size: 13, op: 0.10, rot: -3 },
        { text: '安邦济世', x: 72, y: 16, size: 13, op: 0.10, rot: 4 },
        { text: '正义恒立', x: 86, y: 22, size: 12, op: 0.09, rot: -2 },
        { text: '天下为公', x: 2, y: 54, size: 13, op: 0.10, rot: 0 },
        { text: '报国为怀', x: 0, y: 64, size: 12, op: 0.09, rot: 5 },
        { text: '薪火相传', x: 92, y: 44, size: 13, op: 0.10, rot: -5 },
        { text: '诗画燕园', x: 28, y: 80, size: 13, op: 0.10, rot: 3 },
        { text: '博雅意象', x: 42, y: 84, size: 12, op: 0.09, rot: -4 },
        { text: '一马当先', x: 56, y: 84, size: 12, op: 0.09, rot: 5 },
        { text: '解析理想', x: 10, y: 76, size: 12, op: 0.09, rot: -3 },
        { text: '求导人生', x: 22, y: 78, size: 12, op: 0.09, rot: 4 },
        { text: '城载世界', x: 72, y: 70, size: 12, op: 0.09, rot: 0 },
        { text: '环抱未来', x: 84, y: 66, size: 12, op: 0.09, rot: -3 },

        // ===== 中小字：更多院系口号 =====
        { text: '文以载道', x: 8, y: 22, size: 12, op: 0.08, rot: -6 },
        { text: '历久弥新', x: 20, y: 22, size: 11, op: 0.07, rot: 4 },
        { text: '爱智求真', x: 34, y: 20, size: 11, op: 0.07, rot: -4 },
        { text: '明诚笃行', x: 46, y: 14, size: 11, op: 0.07, rot: 3 },
        { text: '考镜源流', x: 58, y: 12, size: 11, op: 0.07, rot: -3 },
        { text: '古以开新', x: 70, y: 14, size: 11, op: 0.07, rot: 5 },
        { text: '阐释文明', x: 82, y: 12, size: 11, op: 0.07, rot: -2 },
        { text: '社稷天下', x: 6, y: 46, size: 11, op: 0.07, rot: 3 },
        { text: '学以致用', x: 88, y: 50, size: 11, op: 0.07, rot: -5 },
        { text: '心系民生', x: 94, y: 80, size: 11, op: 0.07, rot: 2 },
        { text: '探源生命', x: 64, y: 64, size: 11, op: 0.07, rot: -4 },
        { text: '济世兴邦', x: 52, y: 68, size: 11, op: 0.07, rot: 3 },
        { text: '心怀天下', x: 38, y: 70, size: 11, op: 0.07, rot: -3 },
        { text: '网系四海', x: 24, y: 60, size: 11, op: 0.07, rot: 4 },
        { text: '强国兴邦', x: 36, y: 56, size: 11, op: 0.07, rot: -2 },
        { text: '编译梦想', x: 50, y: 58, size: 11, op: 0.07, rot: 5 },
        { text: '链接未来', x: 62, y: 56, size: 11, op: 0.07, rot: -3 },

        // ===== 小字：点缀装饰 =====
        { text: '思想自由', x: 14, y: 30, size: 11, op: 0.07, rot: 8 },
        { text: '慎思明辨', x: 26, y: 32, size: 10, op: 0.06, rot: -5 },
        { text: '求知求真', x: 40, y: 28, size: 10, op: 0.06, rot: 3 },
        { text: '信以通达', x: 54, y: 30, size: 10, op: 0.06, rot: -4 },
        { text: '管则治世', x: 66, y: 32, size: 10, op: 0.06, rot: 5 },
        { text: '化学宇宙', x: 78, y: 38, size: 10, op: 0.06, rot: -2 },
        { text: '化腐朽为神奇', x: 90, y: 28, size: 10, op: 0.05, rot: 3 },
        { text: '生科不败', x: 8, y: 88, size: 10, op: 0.06, rot: -3 },
        { text: '同芯筑梦', x: 20, y: 90, size: 10, op: 0.06, rot: 4 },
        { text: '工道自然', x: 34, y: 92, size: 10, op: 0.06, rot: -2 },
        { text: '学为家国梦', x: 48, y: 90, size: 10, op: 0.05, rot: 3 },
        { text: '以梦为码', x: 62, y: 90, size: 10, op: 0.06, rot: -4 },
        { text: '一号院系', x: 76, y: 92, size: 10, op: 0.05, rot: 2 },
        { text: '铿锵前行', x: 88, y: 88, size: 10, op: 0.05, rot: -3 },
        { text: '万卷诗书', x: 44, y: 6, size: 11, op: 0.07, rot: 0 },
        { text: '堪用世', x: 56, y: 6, size: 10, op: 0.06, rot: 0 },
    ];

    // 每个词加一个随机延迟，让浮动动画错开
    container.innerHTML = words.map((w, i) =>
        `<span class="wc-word" style="left:${w.x}%;top:${w.y}%;font-size:${w.size}px;opacity:${w.op};--rot:${w.rot}deg;animation-delay:${(i * 0.15).toFixed(2)}s;transform:rotate(${w.rot}deg)">${w.text}</span>`
    ).join('');
}

/* ============================================================
   13. 启动！
   ============================================================ */
function init() {
    // 从 data.js 中读取数据
    allLectures = window.LECTURES_DATA || [];
    
    if (allLectures.length === 0) {
        document.getElementById('resultCount').textContent = '⚠️ 数据加载失败，请检查 data.js 文件';
        return;
    }
    
    // 按来源轮转排序：每个来源各自按日期倒序，然后交替取出
    // 这样首页不会全是某一个学院的讲座，而是各来源穿插展示
    const sourceGroups = {};
    allLectures.forEach(l => {
        if (!sourceGroups[l.source]) sourceGroups[l.source] = [];
        sourceGroups[l.source].push(l);
    });
    // 每组内按日期倒序
    Object.values(sourceGroups).forEach(group => {
        group.sort((a, b) => {
            const dateA = parseLectureDate(a.time);
            const dateB = parseLectureDate(b.time);
            if (!dateA) return 1;
            if (!dateB) return -1;
            return dateB - dateA;
        });
    });
    // 轮转交替：每次从各来源取一条最新的，直到取完
    const sources = Object.keys(sourceGroups);
    const indices = {};
    sources.forEach(s => indices[s] = 0);
    const interleaved = [];
    let remaining = allLectures.length;
    while (remaining > 0) {
        for (const s of sources) {
            if (indices[s] < sourceGroups[s].length) {
                interleaved.push(sourceGroups[s][indices[s]]);
                indices[s]++;
                remaining--;
            }
        }
    }
    allLectures = interleaved;
    
    // 按日期重新划分预告/回顾：2026-06-15之后为预告，其余为回顾
    const cutoffDate = new Date(2026, 5, 15); // JS月份从0开始，5=6月
    allLectures.forEach(l => {
        const date = parseLectureDate(l.time);
        l.type = (date && date >= cutoffDate) ? '预告' : '回顾';
    });
    
    // 生成词云
    generateWordCloud();
    
    // 初始化下拉选项、计数、事件
    initFilterOptions();
    updateTabCounts();
    bindEvents();
    
    // 首次渲染
    render();
    
    console.log(`✅ PKU Lecture Hub 加载完成，共 ${allLectures.length} 条讲座`);
}

// 页面加载完成后启动
document.addEventListener('DOMContentLoaded', init);
