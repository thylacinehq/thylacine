/* Contact form. Posts to our own /api/contact (functions/api/contact.js), which checks the Turnstile token and
   forwards the message. Without JS there is no Turnstile, so the email link above the form is the fallback. */
(() => {
  const form = document.querySelector('form.form');
  if (!form) return;
  const status = form.querySelector('.status');
  const send = form.querySelector('.send');
  const again = form.querySelector('.again');
  const fields = [...form.querySelectorAll('input[name=name], input[name=email], textarea')];
  const ask = {
    name: 'Add your name.',
    email: 'Add an email address Thylacine can reply to.',
    message: 'Tell Thylacine a little about what you are building.',
  };
  const say = (text, state) => { status.textContent = text; status.dataset.state = state || ''; };

  fields.forEach((f) => f.addEventListener('input', () => f.removeAttribute('aria-invalid')));

  again.addEventListener('click', () => {
    form.removeAttribute('data-sent');
    again.hidden = true;
    say('');
    fields[0].focus();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const bad = fields.filter((f) => !f.value.trim() || (f.type === 'email' && !f.validity.valid));
    fields.forEach((f) => (bad.includes(f) ? f.setAttribute('aria-invalid', 'true') : f.removeAttribute('aria-invalid')));
    if (bad.length) {
      say(ask[bad[0].name] || 'Please check the form.', 'error');
      bad[0].focus();
      return;
    }
    const data = Object.fromEntries(new FormData(form));
    if (!data['cf-turnstile-response']) {
      say('One second while the check that you are human finishes, then press Send again.', 'error');
      return;
    }
    send.disabled = true;
    say('Sending...');
    try {
      const res = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      const out = await res.json().catch(() => null);
      if (!res.ok || !out || !out.success) throw new Error((out && out.message) || '');
      form.reset();
      form.dataset.sent = '1';
      again.hidden = false;
      say('Sent. Thylacine will reply by email.', 'ok');
    } catch (err) {
      say(err.message || 'Could not send. Email thylacineworks@gmail.com instead.', 'error');
    } finally {
      send.disabled = false;
      if (window.turnstile) window.turnstile.reset();
    }
  });
})();
