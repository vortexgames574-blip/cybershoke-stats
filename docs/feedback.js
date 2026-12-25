const WEB3FORMS_KEY = '63a38abb-99fc-422e-b49f-14da4dc31f3d';
document.getElementById('send-feedback-btn').onclick = async () => {
  const name = document.getElementById('feedback-name').value.trim() || 'Аноним';
  const text = document.getElementById('feedback-text').value.trim();
  if (!text) return showToast('Введите текст сообщения', 'error');

  const btn = document.getElementById('send-feedback-btn');
  const prevText = btn.innerText;
  btn.innerText = 'Отправка...';
  btn.disabled = true;

  try {
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: WEB3FORMS_KEY,
        subject: '🎮 GEIMERI CS2 — новый отзыв с сайта',
        from_name: 'GEIMERI CS2 Stats',
        'Ник игрока': name,
        'Сообщение': text
      })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Отправлено! Спасибо за фидбек.', 'success');
      document.getElementById('feedback-text').value = '';
      document.getElementById('feedback-name').value = '';
      closeFeedback();
    } else {
      throw new Error(data.message || 'Ошибка отправки');
    }
  } catch (e) {
    showToast('Не удалось отправить. Попробуйте позже.', 'error');
    console.error(e);
  } finally {
    btn.innerText = prevText;
    btn.disabled = false;
  }
};
