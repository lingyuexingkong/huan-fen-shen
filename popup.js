// 实时读取已存设置
document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.local.get(['apiUrl', 'apiKey', 'modelName'], (result) => {
    // 加上判断，防止页面已关闭导致报错
    const elUrl = document.getElementById('apiUrl');
    const elKey = document.getElementById('apiKey');
    const elModel = document.getElementById('modelName');
    
    if (elUrl && result.apiUrl) elUrl.value = result.apiUrl;
    if (elKey && result.apiKey) elKey.value = result.apiKey;
    if (elModel && result.modelName) elModel.value = result.modelName;
  });
});

// 实时保存
const inputs = ['apiUrl', 'apiKey', 'modelName'];
inputs.forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      chrome.storage.local.set({ [id]: val });
    });
  }
});

// 保存按钮
const saveBtn = document.getElementById('saveBtn');
if (saveBtn) {
  saveBtn.addEventListener('click', () => {
    const apiUrl = document.getElementById('apiUrl').value.trim();
    const apiKey = document.getElementById('apiKey').value.trim();
    const modelName = document.getElementById('modelName').value.trim();

    chrome.storage.local.set({ apiUrl, apiKey, modelName }, () => {
      const status = document.getElementById('status');
      if (status) {
        status.style.display = 'block';
        setTimeout(() => status.style.display = 'none', 1500);
      }
    });
  });
}