(function () {
    // Prevent duplicate initialization if this file is accidentally included twice.
    if (window.__portfolioScriptInitialized) return;
    window.__portfolioScriptInitialized = true;

    window.addEventListener('load', function () {
        alert('Welcome to my portfolio!');
    });

    document.addEventListener('DOMContentLoaded', function () {
        document.querySelectorAll('nav a').forEach(function (anchor) {
            anchor.addEventListener('click', function (e) {
                const targetId = this.getAttribute('href');
                if (!targetId || !targetId.startsWith('#')) return;

                const target = document.querySelector(targetId);
                if (!target) return;

                e.preventDefault();
                target.scrollIntoView({ behavior: 'smooth' });
            });
        });

        const form = document.getElementById('contact-form');
        const formStatus = document.getElementById('formStatus');

        if (form && formStatus) {
            form.addEventListener('submit', async function (event) {
                event.preventDefault();

                const submitButton = form.querySelector('button[type="submit"]');
                const formData = new FormData(form);
                const payload = {
                    name: String(formData.get('name') || '').trim(),
                    email: String(formData.get('email') || '').trim(),
                    message: String(formData.get('message') || '').trim()
                };

                if (!payload.name || !payload.email || !payload.message) {
                    showStatus('Please fill in all fields.', false);
                    return;
                }

                const apiUrl = window.location.protocol === 'file:'
                    ? 'http://localhost:3000/api/contact'
                    : '/api/contact';

                if (submitButton) submitButton.disabled = true;
                showStatus('Sending your message...', true);

                try {
                    const response = await fetch(apiUrl, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(payload)
                    });

                    let result = {};
                    try {
                        result = await response.json();
                    } catch (_) {
                        result = {};
                    }

                    if (!response.ok || !result.success) {
                        throw new Error(result.message || 'Unable to send your message.');
                    }

                    form.reset();
                    showStatus(result.message || 'Your message has been sent successfully!', true);
                } catch (error) {
                    console.error('Contact form error:', error);
                    showStatus(
                        'Could not send the message. Please make sure the server is running on port 3000.',
                        false
                    );
                } finally {
                    if (submitButton) submitButton.disabled = false;
                }
            });
        }

        function showStatus(message, success) {
            formStatus.textContent = message;
            formStatus.style.display = 'block';
            formStatus.style.color = success ? 'green' : 'red';
        }
    });

    setTimeout(function () {
        document.title = 'Thanks for visiting My Portfolio!';
    }, 3000);

    window.toggleDarkMode = function () {
        document.body.classList.toggle('dark-mode');
    };
})();
