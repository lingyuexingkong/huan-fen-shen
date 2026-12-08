// ============================================
// 换分身 — switcher.js (增强版)
// ============================================

window.__hfs = window.__hfs || {};

window.__hfs.switchToNewSession = async function(handoffText) {
  console.log('[换分身] 开始执行自动切换流程...');

  // 1. 寻找“新建对话”按钮 (多管齐下，提高兼容性)
  let newChatBtn = document.querySelector('button[aria-label="新建对话"]') || 
                   document.querySelector('button[aria-label="新对话"]') ||
                   document.querySelector('button[aria-label="新建聊天"]') ||
                   document.querySelector('.new-chat-btn') ||
                   document.querySelector('[class*="new-chat"]') ||
                   document.querySelector('a[href="/chat"]');

  // 如果还是找不到，尝试通过文字找
  if (!newChatBtn) {
    const allElements = Array.from(document.querySelectorAll('div, span, a, button'));
    newChatBtn = allElements.find(el => {
      const text = (el.textContent || '').trim();
      return text === '新建对话' || text === '新对话' || text === '开启新对话';
    });
  }

  if (!newChatBtn) {
    alert('找不到“新建对话”按钮，请手动点击新建，然后手动粘贴清单。（已为您复制到剪贴板）');
    navigator.clipboard.writeText(handoffText);
    return;
  }

  // 2. 模拟点击新建对话
  newChatBtn.click();
  console.log('[换分身] 已点击新建对话按钮');

  // 3. 轮询等待新的输入框出现（因为 SPA 切换需要时间）
  let retries = 0;
  const maxRetries = 30; // 最多等 15 秒 (500ms * 30)
  
  const findInputAndFill = setInterval(() => {
    retries++;
    // 寻找输入框
    const inputBox = document.querySelector('textarea');
    
    // 找到了输入框，并且它没有被禁用
    if (inputBox && !inputBox.disabled) {
      // 先检查一下这个输入框是不是真的空的（防止抓到旧窗口的输入框）
      if (inputBox.value.trim().length > 0) {
        return; // 如果不是空的，说明还没切换过去，继续等
      }

      clearInterval(findInputAndFill);
      
      // 加上引导语
      const finalText = `以下是前一个工作阶段的交接清单，请基于此继续工作：\n\n${handoffText}\n\n我已了解以上内容，请继续。`;
      
      // 4. 填入输入框 (应对 React/Vue 绑定的关键操作)
      inputBox.focus();
      // 原生 setter 防止框架拦截
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
      nativeInputValueSetter.call(inputBox, finalText);
      // 派发 input 事件，让页面识别到文字变化，激活发送按钮
      inputBox.dispatchEvent(new Event('input', { bubbles: true }));

      console.log('[换分身] 文字已填入，准备发送...');

      // 5. 等待一小会儿让发送按钮变亮，然后模拟点击发送
      setTimeout(() => {
        let sendBtn = document.querySelector('button[aria-label="发送"]') || 
                      document.querySelector('button[aria-label="发送消息"]') ||
                      document.querySelector('.send-btn');
        
        // 找带特定图标的发送按钮
        if (!sendBtn) {
          const allBtns = Array.from(document.querySelectorAll('button'));
          // 找最后一个通常也是发送按钮
          if (allBtns.length > 0) {
             sendBtn = allBtns[allBtns.length - 1]; 
          }
        }

        if (sendBtn && !sendBtn.disabled) {
          sendBtn.click();
          console.log('[换分身] 发送成功！');
          
          // 通知 content_monitor 重置状态
          chrome.runtime.sendMessage({ action: 'startNewSession' });
          
          // 提示用户
          const toast = document.createElement('div');
          toast.textContent = '换分身成功！';
          Object.assign(toast.style, {
            position: 'fixed', top: '20px', left: '50%', transform: 'translateX(-50%)',
            background: '#52c41a', color: '#fff', padding: '8px 24px', borderRadius: '4px',
            zIndex: '999999', fontSize: '14px', boxShadow: '0 4px 12px rgba(0,0,0,0.2)'
          });
          document.body.appendChild(toast);
          setTimeout(() => toast.remove(), 3000);

        } else {
          // 没找到发送按钮，可能是需要回车键
          console.log('[换分身] 未找到发送按钮，尝试模拟回车键');
          const enterEvent = new KeyboardEvent('keydown', {
            key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
          });
          inputBox.dispatchEvent(enterEvent);
        }
      }, 800); // 停顿 800ms 等 UI 响应（稍微加长了一点，更稳）
    }

    // 超时处理
    if (retries >= maxRetries) {
      clearInterval(findInputAndFill);
      alert('新建对话加载超时，请手动粘贴清单。已为您复制到剪贴板。');
      navigator.clipboard.writeText(handoffText);
    }
  }, 500);
};