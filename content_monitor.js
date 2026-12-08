// ============================================
// 换分身 — content_monitor.js（深哥优化版）
// 适配：智谱清言当前页面结构
// ============================================
if (!window.__hfs) {
  window.__hfs = {};
}

const platformAdapters = {
  chatglm: {
    userMessage: '[class*="user-message-item"]',
    aiMessage: '[class*="assistant-message-item"]',
    newChatButton: 'button[aria-label="新建对话"]',
    inputBox: 'textarea',
    sendButton: 'button[aria-label="发送"]'
  },
  generic: {
    userMessage: '',
    aiMessage: ''
  }
};

const activeAdapter = platformAdapters.chatglm;

const monitorState = {
  roundCount: 0,
  userCount: 0,
  aiCount: 0,
  currentContainer: null,
  observer: null,
  heartbeatId: null,
  isMonitoring: false,
  dialogCache: []
};
window.__hfs.monitorState = monitorState;
window.__hfs.platformAdapters = platformAdapters;
window.__hfs.activeAdapter = activeAdapter;

// ============================================
// 智能查找对话容器：找包含最多消息项的父元素
// ============================================
function findChatContainer() {
  const userSel = activeAdapter.userMessage;
  const aiSel = activeAdapter.aiMessage;
  if (!userSel || !aiSel) return null;
  
  const msgNodes = document.querySelectorAll(`${userSel}, ${aiSel}`);
  if (msgNodes.length === 0) return null;
  
  // 找到所有消息的最近公共祖先（LCA）大致位置
  // 简单做法：找最后一个消息的父级往上，看哪个容器包含所有消息
  let container = msgNodes[0].parentElement;
  while (container) {
    const count = container.querySelectorAll(`${userSel}, ${aiSel}`).length;
    if (count === msgNodes.length) {
      return container; // 找到了完全包裹所有消息的最小容器
    }
    container = container.parentElement;
  }
  
  return document.body; // 兜底
}

// ============================================
// 内容提取
// ============================================
function extractMessageContent(element) {
  const markdownBody = element.querySelector('.markdown-body');
  if (markdownBody) return (markdownBody.innerText || markdownBody.textContent || '').trim();
  
  const partBubble = element.querySelector('.part-bubble');
  if (partBubble) return (partBubble.innerText || partBubble.textContent || '').trim();
  
  const clone = element.cloneNode(true);
  const codeMirrors = clone.querySelectorAll('[class*="code-mirror"], [class*="CodeMirror"]');
  codeMirrors.forEach(cm => cm.remove());
  let text = (clone.innerText || clone.textContent || '').trim();

  if (text.includes("正在思考")) return null;
  text = text.replace(/^思考结束\s*/, "");
  return text;
}

// ============================================
// 扫描消息
// ============================================
function scanExistingMessages() {
  const userSel = activeAdapter.userMessage;
  const aiSel = activeAdapter.aiMessage;
  if (!userSel || !aiSel) return;

  // 在全局范围搜索，但通过 offsetParent 过滤掉隐藏的（比如侧边栏历史记录可能隐藏）
  const nodes = Array.from(document.querySelectorAll(`${userSel}, ${aiSel}`));
  
  monitorState.dialogCache = [];
  monitorState.userCount = 0;
  monitorState.aiCount = 0;

  nodes.forEach(msgEl => {
    // 过滤掉被隐藏的元素（如折叠的侧边栏）
    if (msgEl.offsetParent === null) return;
    
    const role = msgEl.matches(userSel) ? 'user' : 'assistant';
    const content = extractMessageContent(msgEl);
    if (content) {
      monitorState.dialogCache.push({ role, content, timestamp: Date.now() });
      if (role === 'user') monitorState.userCount++;
      if (role === 'assistant') monitorState.aiCount++;
    }
  });

  monitorState.roundCount = Math.min(monitorState.userCount, monitorState.aiCount);
  window.__hfs.monitorState = monitorState;
}

function debounce(fn, delay) {
  let timer = null;
  return function() {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, arguments), delay);
  };
}

const scanDebounced = debounce(scanExistingMessages, 300);

// ============================================
// 监听与重绑
// ============================================
function onDialogMutation() {
  scanDebounced();
}

function bindDialogObserver() {
  const container = findChatContainer();
  
  // 如果容器没变且observer存在，不重复绑定
  if (monitorState.currentContainer === container && monitorState.observer) {
    return true;
  }

  if (monitorState.observer) {
    monitorState.observer.disconnect();
  }
  
  monitorState.currentContainer = container || document.body;
  
  monitorState.observer = new MutationObserver(onDialogMutation);
  monitorState.observer.observe(monitorState.currentContainer, { 
    childList: true, 
    subtree: true,
    characterData: true // 监听文字变化，处理打字机输出
  });
  
  monitorState.isMonitoring = true;
  window.__hfs.monitorState = monitorState;
  scanExistingMessages(); // 立即扫一次
  return true;
}

const checkAndRebind = debounce(() => {
  bindDialogObserver();
}, 500);

function startHeartbeat() {
  monitorState.heartbeatId = setInterval(() => {
    // 如果当前容器脱离文档了（SPA路由切换），重新绑定
    if (monitorState.currentContainer && !document.contains(monitorState.currentContainer)) {
      checkAndRebind();
    }
  }, 3000);
}

// ============================================
// 消息总线
// ============================================
if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    const st = window.__hfs.monitorState || {};
    switch (request.action) {
      case 'getRoundCount':
        sendResponse({ roundCount: st.roundCount || 0, isMonitoring: st.isMonitoring || false });
        break;
      case 'getDialogHistory':
        sendResponse({ dialogCache: st.dialogCache || [], roundCount: st.roundCount || 0 });
        break;
      case 'getMonitorState':
        sendResponse({ monitorState: st });
        break;
      case 'startNewSession':
        if (st) {
          st.roundCount = 0; st.userCount = 0; st.aiCount = 0; st.dialogCache = [];
        }
        sendResponse({ success: true });
        break;
      case 'getAdapterInfo':
        sendResponse({ platform: 'chatglm', selectors: { ...activeAdapter } });
        break;
      default:
        sendResponse({ error: 'unknown action' });
    }
    return true;
  });
}

// ============================================
// 初始化
// ============================================
function init() {
  // 劫持路由，处理 SPA 页面切换
  const originalPush = history.pushState;
  history.pushState = function() { originalPush.apply(this, arguments); checkAndRebind(); };
  const originalReplace = history.replaceState;
  history.replaceState = function() { originalReplace.apply(this, arguments); checkAndRebind(); };
  window.addEventListener('popstate', checkAndRebind);

  function tryInit() {
    bindDialogObserver();
    startHeartbeat();
    console.log('[换分身] 监控已启动');
    console.log('[换分身] 当前轮数:', monitorState.roundCount);
    console.log('[换分身] 缓存消息:', monitorState.dialogCache.length);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(tryInit, 1000);
  } else {
    window.addEventListener('DOMContentLoaded', () => setTimeout(tryInit, 1000));
  }
}

init();