// ============================================
// 换分身 — content_ui.js
// ============================================

(function() {
  if (document.getElementById('hfs-float-btn')) return;

  // 1. 悬浮按钮
  const btn = document.createElement('div');
  btn.id = 'hfs-float-btn';
  btn.innerHTML = '换分身 <span id="hfs-round-badge" style="background:#ff4d4f; color:#fff; border-radius:10px; padding:0 6px; font-size:12px; margin-left:4px; display:none;">0</span>';
  
  Object.assign(btn.style, {
    position: 'fixed', bottom: '80px', right: '24px',
    background: '#4f8ef7', color: '#fff', padding: '10px 16px',
    borderRadius: '20px', cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)', fontSize: '14px',
    fontWeight: 'bold', zIndex: '999999', userSelect: 'none', transition: 'transform 0.2s'
  });
  btn.onmouseenter = () => btn.style.transform = 'scale(1.05)';
  btn.onmouseleave = () => btn.style.transform = 'scale(1)';
  document.body.appendChild(btn);

  // 2. 气泡框
  const popover = document.createElement('div');
  popover.id = 'hfs-popover';
  Object.assign(popover.style, {
    position: 'fixed', bottom: '140px', right: '24px', width: '320px',
    background: '#fff', borderRadius: '12px', boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
    padding: '16px', zIndex: '1000000', display: 'none', fontFamily: 'sans-serif', border: '1px solid #eee'
  });
  popover.innerHTML = `
    <div style="font-size:14px; font-weight:bold; margin-bottom:10px; color:#333;">请输入你接下来关注的要点</div>
    <textarea id="hfs-focus-input" placeholder="例如：我们继续写后端的登录接口..." style="width:100%; height:80px; padding:8px; border:1px solid #ddd; border-radius:6px; font-size:13px; resize:none; box-sizing:border-box; margin-bottom:12px; outline:none;"></textarea>
    <div style="display:flex; justify-content:flex-end; gap:8px;">
      <button id="hfs-cancel-btn" style="padding:6px 12px; background:#f5f5f5; border:none; border-radius:4px; cursor:pointer; color:#666;">取消</button>
      <button id="hfs-save-btn" style="padding:6px 12px; background:#4f8ef7; color:#fff; border:none; border-radius:4px; cursor:pointer;">保存并切换</button>
    </div>
  `;
  document.body.appendChild(popover);

  // 3. 更新轮数
  function updateBadge() {
    const st = window.__hfs?.monitorState;
    if (st) {
      const badge = document.getElementById('hfs-round-badge');
      if (badge) {
        badge.textContent = st.roundCount;
        badge.style.display = st.roundCount >= 15 ? 'inline-block' : 'none';
      }
    }
  }

  // 4. 事件绑定
  btn.addEventListener('click', () => {
    popover.style.display = popover.style.display === 'none' ? 'block' : 'none';
    updateBadge();
  });

  document.getElementById('hfs-cancel-btn').addEventListener('click', () => {
    popover.style.display = 'none';
  });

  document.getElementById('hfs-save-btn').addEventListener('click', () => {
    const focus = document.getElementById('hfs-focus-input').value.trim();
    if (!focus) {
      alert('请先输入你关注的要点');
      return;
    }
    
    const st = window.__hfs?.monitorState;
    if (!st || !st.dialogCache || st.dialogCache.length === 0) {
      alert('没有抓取到对话历史，无法生成交接清单');
      return;
    }

    const btnSave = document.getElementById('hfs-save-btn');
    btnSave.textContent = '大模型思考中...';
    btnSave.disabled = true;
    
    // 发送给 background.js
    chrome.runtime.sendMessage({
      action: 'generateHandoff',
      focusText: focus,
      dialogCache: st.dialogCache
    }, (response) => {
      btnSave.textContent = '保存并切换';
      btnSave.disabled = false;

      if (response && response.success) {
        popover.style.display = 'none';
        document.getElementById('hfs-focus-input').value = '';
        
        // 【修改点】调用 switcher.js 进行自动换窗口
        if (window.__hfs && typeof window.__hfs.switchToNewSession === 'function') {
          window.__hfs.switchToNewSession(response.handoffText);
        } else {
          alert('交接清单生成成功！但切换模块未加载。\n\n预览：\n' + response.handoffText.substring(0, 150) + '...');
        }
      } else {
        alert('生成失败：' + (response?.error || '未知错误，请检查 API 配置'));
      }
    });
  });

  setInterval(updateBadge, 1000);
  console.log('[换分身] UI 及 通信 模块已注入');
})();