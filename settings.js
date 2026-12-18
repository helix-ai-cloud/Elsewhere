const prefs = $('#prefs'),
  secret = $('#secret'),
  msg = $('#msg')
let pendingWord, setup
function applyInfo(m) {
  const noVault = m.hasVault === false
  $('#remember').parentElement.hidden = noVault
  $('#remember').parentElement.style.display = noVault ? 'none' : ''
  $('#load').hidden = $('#forget').hidden = noVault
  setup = m
  auto = m.auto
  $('#web').disabled = !m.canSearch
  if (!m.canSearch) $('#web').checked = false
  $('#webHelp').textContent =
    m.version < 5
      ? '请升级本地服务后使用联网参考。'
      : !m.canSearch
        ? '请先应用或载入 DeepSeek 官方 API 配置。'
        : '仅本页生效。每个新主题额外请求 deepseek-flash 判断是否搜索，可能产生模型与工具费用。续写沿用摘要，来源见混音。'
  $('#mode').textContent = auto ? m.model + ' · 自动续写' : '未配置 API'
  $('#base').value = m.base
  $('#model').value = m.model
  secret.value = ''
  secret.placeholder = m.hasKey ? '已配置 · 同一地址留空沿用' : 'sk-… 或本地 HTTP 留空'
}
function openSettings(word) {
  pendingWord = word
  $('aside').hidden = true
  msg.textContent = '无效乐谱最多重试一次，测试和重试可能产生费用。'
  prefs.showModal()
}
$('#api').onclick = () => openSettings()
$('#close').onclick = () => prefs.close()
prefs.onclose = () => {
  secret.value = ''
  pendingWord = undefined
  if (setup) applyInfo(setup)
}
fetch('/mode')
  .then((r) => r.json())
  .then(applyInfo)
  .catch(() => show('请通过本地服务打开'))
for (const action of ['save', 'test', 'load', 'forget']) {
  $('#' + action).onclick = async () => {
    if (action === 'forget' && !confirm('清除当前配置和钥匙串中保存的密钥？')) return
    const buttons = prefs.querySelectorAll('button:not(#close)')
    buttons.forEach((b) => (b.disabled = true))
    msg.textContent = action === 'test' ? '正在验证模型能否生成可演奏的乐谱…' : '处理中…'
    try {
      const r = await fetch('/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base: $('#base').value.trim(),
          model: $('#model').value.trim(),
          key: secret.value,
          remember: $('#remember').checked,
        }),
      })
      const data = await r.json()
      if (!r.ok) throw Error(data.error)
      if (action === 'test') {
        msg.textContent = '测试成功 · 收到 ' + data.count + ' 个音符。点击应用配置生效。'
        return
      }
      applyInfo(data)
      if (active && !demo) {
        controller?.abort()
        controller = null
        active = false
        retire(ctx.currentTime, 0.25)
        end = 0
        changing = false
      }
      show(auto ? '已应用配置 · 点击播放' : '请配置 API')
      if (action === 'save') {
        const word = pendingWord
        prefs.close()
        if (word !== undefined) begin(word)
      } else msg.textContent = auto ? '已载入并启用，可关闭设置。' : '已清除配置'
    } catch (e) {
      msg.textContent = e.message
    } finally {
      buttons.forEach((b) => (b.disabled = false))
    }
  }
}
document.getElementById('base').oninput = () => {
  secret.value = ''
  secret.placeholder = '请填写此地址的密钥'
}
