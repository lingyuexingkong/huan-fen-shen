// 后台 Service Worker
let keepAliveTimer = null;

// MV3 保活机制
function startKeepAlive() {
  if (keepAliveTimer) clearInterval(keepAliveTimer);
  keepAliveTimer = setInterval(() => {
    chrome.runtime.getPlatformInfo();
  }, 20000);
}

function stopKeepAlive() {
  if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'generateHandoff') {
    startKeepAlive();
    
    // 异步执行生成逻辑
    generateHandoff(request.focusText, request.dialogCache)
      .then(handoffText => {
        sendResponse({ success: true, handoffText });
      })
      .catch(err => {
        sendResponse({ success: false, error: err.message });
      })
      .finally(() => {
        stopKeepAlive();
      });
      
    return true; // 告诉 Chrome 这是异步响应
  }
});

async function generateHandoff(focusText, dialogCache) {
  const settings = await new Promise(resolve => chrome.storage.local.get(['apiUrl', 'apiKey', 'modelName'], resolve));
  if (!settings.apiKey || !settings.apiUrl) {
    throw new Error('请先点击右上角插件图标，配置 API Key 和地址');
  }

  // 拼接对话历史
  const historyText = dialogCache.map(msg => `[${msg.role === 'user' ? '用户' : 'AI'}]: ${msg.content}`).join('\n\n');

  // 核心 Prompt (参考卷宗 4.3)
  const prompt = `以下是用户与AI的对话历史。用户表示接下来关注的要点是：${focusText}。
请根据这个关注点，从对话历史中提取相关内容，生成交接清单。交接清单应包含：
1. 用户的核心需求和项目背景（与关注点相关的部分）
2. 当前进展：已完成了什么、正在做什么
3. 关键代码片段：与关注点直接相关的代码
4. 未解决的问题：当前卡在哪里
5. 重要约束条件：用户明确要求的设计规范、安全要求等
删除以下内容：
- 已验证通过且与关注点无关的模块
- 废弃的调试过程和中间版本
- 与关注点无关的闲聊和讨论
交接清单应该简洁清晰，能让一个新的AI助手快速接手继续工作。不要编造对话中没有的信息。

【对话历史】：
${historyText}`;

  const response = await fetch(settings.apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify({
      model: settings.modelName || 'deepseek-chat',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`API请求失败: ${response.status} - ${errText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}