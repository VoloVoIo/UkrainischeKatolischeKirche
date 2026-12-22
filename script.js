document.addEventListener('DOMContentLoaded', () => {

    /* НАЛАШТУВАННЯ GOOGLE ТАБЛИЦІ */
    const googleSheetUrl = "https://docs.google.com/spreadsheets/d/e/2PACX-1vT1yNB7bk-0nLbM5Mice_LAbKgksm4PkAYiVgOHNlmBqUaYYbvsolEC7V2wE5raFVb9ZlmWCFSHBu67/pub?output=csv";

    // --- ФУНКЦІЇ ДЛЯ РОБОТИ З НОВИНАМИ ---

    function formatDate(dateString) {
        if (!dateString) return '';
        const options = { year: 'numeric', month: 'long', day: 'numeric' };
        return new Date(dateString).toLocaleDateString('uk-UA', options);
    }

    // Автоматичне форматування тексту з таблиці (абзаци, переноси, жирний шрифт)
    function formatNewsText(text) {
        if (!text) return '';
        // Текст уже з HTML-абзацами чи списками: не загортаємо його ще раз
        if (/<(p|ul|ol|h[2-6]|div)[\s>]/i.test(text)) return text;
        let formatted = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        const paragraphs = formatted.split(/\n\s*\n/);
        return paragraphs.map(p => `<p>${p.trim().replace(/\n/g, '<br>')}</p>`).join('');
    }

    function escapeHTML(text) {
        return (text || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    }

    // Зменшена копія фото з img/web/. Якщо її ще немає, показуємо оригінал.
    function photo(url, size, alt, cls) {
        const original = url.trim();
        const local = original.match(/^(?:https:\/\/ugkk-augsburg\.de)?\/?(?:\.\/)?img\/(?!UkPG)([^\/]+)\.(?:jpe?g|png)$/i);
        const src = local ? `img/web/${local[1]}-${size}.webp` : original;
        const full = local ? `img/web/${local[1]}-1600.webp` : original;
        return `<img src="${escapeHTML(src)}" data-original="${escapeHTML(original)}" data-full="${escapeHTML(full)}" alt="${escapeHTML(alt)}" class="${cls}" loading="lazy">`;
    }
    document.addEventListener('error', e => {
        const img = e.target;
        if (img.tagName !== 'IMG' || !img.dataset.full || !img.classList.length) return;
        if (img.dataset.original) {
            img.src = img.dataset.full = img.dataset.original;
            delete img.dataset.original;
        } else if (img.classList.contains('gallery-item')) img.remove(); // у таблиці вказано неіснуюче фото
    }, true);

    function createCardHTML(item, index) {
        let imgContainerHTML = '';
        if (item.image_url && item.image_url.trim() !== "") {
            imgContainerHTML = `
                <div class="card-img-container">
                    ${photo(item.image_url, 800, item.title, 'card-photo')}
                </div>`;
        } else {
            const bgClass = item.modal_bg_color || 'icon-bg-blue';
            const iconClass = item.icon_class || 'fas fa-newspaper'; 
            imgContainerHTML = `
                <div class="card-img-container ${bgClass}">
                    <i class="${iconClass} card-placeholder-icon"></i>
                </div>`;
        }

        return `
            <article class="card reveal-up" data-index="${index}">
                ${imgContainerHTML}
                <div class="card-content">
                    <span class="news-date"><i class="far fa-calendar-alt"></i> ${formatDate(item.date)}</span>
                    <h3>${escapeHTML(item.title)}</h3>
                    <div class="news-preview-text">${formatNewsText(item.short_text)}</div>
                    <button class="read-more btn-dynamic-modal">Читати далі <i class="fas fa-arrow-right"></i></button>
                </div>
            </article>
        `;
    }

    function renderNews(data) {
        data.sort((a, b) => new Date(b.date) - new Date(a.date));

        const homeGrid = document.getElementById('news-grid-home');
        const archiveGrid = document.getElementById('news-grid-archive');

        if (homeGrid) {
            homeGrid.innerHTML = '';
            const latestNews = data.slice(0, 3);
            latestNews.forEach((item, index) => {
                homeGrid.innerHTML += createCardHTML(item, index);
            });
            setupDynamicModal(latestNews);
        }

        if (archiveGrid) {
            archiveGrid.innerHTML = '';
            data.forEach((item, index) => {
                archiveGrid.innerHTML += createCardHTML(item, index);
            });
            setupDynamicModal(data);
            initTimelineSlider(data); 
        }
        
        observeRevealElements();
    }

    function setupDynamicModal(data) {
        const modal = document.getElementById('modal-news-dynamic');
        if (!modal) return;

        document.body.addEventListener('click', function(e) {
            if (e.target.closest('.btn-dynamic-modal')) {
                e.preventDefault();
                const btn = e.target.closest('.btn-dynamic-modal');
                const card = btn.closest('.card');
                const index = card.getAttribute('data-index');
                const item = data[index];

                if (item) {
                    const mTitle = document.getElementById('dynamic-news-title');
                    const mImgContainer = document.getElementById('dynamic-news-img-container');
                    const mDate = document.getElementById('dynamic-news-date');
                    const mContent = document.getElementById('dynamic-news-content');

                    mTitle.textContent = item.title;
                    mDate.innerHTML = `<i class="far fa-calendar-alt"></i> ${formatDate(item.date)}`;
                    
                    let fullHtml = formatNewsText(item.full_text) || "";
                    if (item.gallery_urls && item.gallery_urls.trim() !== "") {
                        const urls = item.gallery_urls.split(',').map(u => u.trim()).filter(u => u);
                        if (urls.length > 0) {
                            fullHtml += `
                            <div class="modal-gallery-wrapper">
                                <h4 style="font-family: 'Merriweather', serif; color: var(--primary-color);">Фотогалерея</h4>
                                <div class="modal-gallery">`;
                            urls.forEach(url => {
                                fullHtml += photo(url, 800, `${item.title}, фото`, 'gallery-item');
                            });
                            fullHtml += `</div></div>`;
                        }
                    }
                    mContent.innerHTML = fullHtml;

                    if (item.image_url && item.image_url.trim() !== "") {
                        mImgContainer.innerHTML = photo(item.image_url, 1600, item.title, 'modal-hero-img');
                    } else {
                        const bgClass = item.modal_bg_color || 'icon-bg-blue';
                        const iconClass = item.icon_class || 'fas fa-newspaper';
                        mImgContainer.innerHTML = `
                            <div style="height: 200px; display: flex; align-items: center; justify-content: center;" class="${bgClass}">
                                <i class="${iconClass}" style="font-size: 5rem; color: var(--primary-color);"></i>
                            </div>`;
                    }

                    modal.style.display = 'block';
                    document.body.style.overflow = 'hidden';
                }
            }
        });

        const closeBtn = modal.querySelector('.close');
        if(closeBtn) {
            closeBtn.addEventListener('click', () => {
                modal.style.display = 'none';
                document.body.style.overflow = 'auto';
            });
        }
        
        window.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.style.display = 'none';
                document.body.style.overflow = 'auto';
            }
        });
    }

    function initTimelineSlider(newsItems) {
        const sliderContainer = document.getElementById('archive-timeline-container');
        const slider = document.getElementById('archive-date-slider');
        const dateLabel = document.getElementById('timeline-current-date');
        const newsCards = document.querySelectorAll('#news-grid-archive .card');

        if (!slider || newsItems.length === 0 || newsCards.length === 0) return;

        sliderContainer.style.display = 'flex';
        slider.max = newsItems.length - 1;
        slider.value = 0;

        if(newsItems[0].date) {
            dateLabel.innerText = formatDate(newsItems[0].date);
        }

        slider.addEventListener('input', (e) => {
            const index = parseInt(e.target.value);
            const targetCard = newsCards[index];
            const targetData = newsItems[index];

            if (targetCard) {
                const headerOffset = 120;
                const elementPosition = targetCard.getBoundingClientRect().top;
                const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
                window.scrollTo({
                     top: offsetPosition,
                     behavior: "smooth"
                });
                
                if(targetData.date) {
                    dateLabel.innerText = formatDate(targetData.date);
                    
                    dateLabel.style.opacity = '1';
                    dateLabel.style.transform = 'translateX(0)';
                    
                    clearTimeout(window.sliderDateTimeout);
                    window.sliderDateTimeout = setTimeout(() => {
                        dateLabel.style.opacity = '0';
                        dateLabel.style.transform = 'translateX(20px)';
                    }, 1500);
                }
            }
        });
    }

    function parseCSV(text) {
        const rows = [];
        let currentRow = [];
        let currentCell = '';
        let inQuotes = false;

        for (let i = 0; i < text.length; i++) {
            const char = text[i];
            const nextChar = text[i + 1];

            if (char === '"') {
                if (inQuotes && nextChar === '"') {
                    currentCell += '"'; 
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } 
            else if (char === ',' && !inQuotes) {
                currentRow.push(currentCell.trim());
                currentCell = '';
            } 
            else if ((char === '\r' || char === '\n') && !inQuotes) {
                if (currentCell || currentRow.length > 0) {
                    currentRow.push(currentCell.trim());
                    if (currentRow.length > 1) rows.push(currentRow);
                }
                currentRow = [];
                currentCell = '';
                if (char === '\r' && nextChar === '\n') i++;
            } 
            else {
                currentCell += char;
            }
        }
        if (currentCell || currentRow.length > 0) {
            currentRow.push(currentCell.trim());
            if (currentRow.length > 1) rows.push(currentRow);
        }

        const headers = rows[0]; 
        const result = [];

        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            const obj = {};
            headers.forEach((header, index) => {
                obj[header.trim()] = row[index] || "";
            });
            result.push(obj);
        }
        return result;
    }

    if (googleSheetUrl) {
        fetch(googleSheetUrl)
            .then(response => {
                if (!response.ok) throw new Error(response.status);
                return response.text();
            })
            .then(csvText => {
                const sheetData = parseCSV(csvText);
                renderNews(sheetData);
            })
            .catch(error => {
                console.warn("Помилка завантаження таблиці:", error);
                const grid = document.getElementById('news-grid-home') || document.getElementById('news-grid-archive');
                if (grid) grid.innerHTML = '<p class="news-message">Новини зараз не завантажилися. Перегляньте їх у <a href="https://www.facebook.com/groups/911745990251343/">групі парафії у Facebook</a>.</p>';
            });
    }

    // --- STANDARD SITE CODE ---

    const burger = document.getElementById('burger');
    const nav = document.getElementById('nav-list');
    const navLinks = document.querySelectorAll('.nav-link');
    const header = document.getElementById('header');

    if (burger) {
        burger.addEventListener('click', () => {
            nav.classList.toggle('nav-active');
            burger.classList.toggle('toggle');
            burger.setAttribute('aria-expanded', burger.classList.contains('toggle'));
            
            if(burger.classList.contains('toggle')) {
                burger.children[0].style.transform = 'rotate(-45deg) translate(-5px, 6px)';
                burger.children[1].style.opacity = '0';
                burger.children[2].style.transform = 'rotate(45deg) translate(-5px, -6px)';
            } else {
                burger.children[0].style.transform = 'none';
                burger.children[1].style.opacity = '1';
                burger.children[2].style.transform = 'none';
            }
        });
    }

    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            if(nav.classList.contains('nav-active')){
                nav.classList.remove('nav-active');
                burger.classList.remove('toggle');
                burger.setAttribute('aria-expanded', 'false');
                if(burger) {
                    burger.children[0].style.transform = 'none';
                    burger.children[1].style.opacity = '1';
                    burger.children[2].style.transform = 'none';
                }
            }
        });
    });

    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }
    });

    function observeRevealElements() {
        const revealElements = document.querySelectorAll('.reveal, .reveal-left, .reveal-right, .reveal-up');
        const revealObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('active');
                    observer.unobserve(entry.target); 
                }
            });
        }, {
            root: null,
            threshold: 0,
            rootMargin: "0px 0px 100px 0px"
        });
        revealElements.forEach(el => revealObserver.observe(el));
    }
    observeRevealElements();

    const modalBtns = document.querySelectorAll('.btn-modal');
    const closeBtns = document.querySelectorAll('.close:not(.dynamic-close)');

    modalBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const modalId = btn.getAttribute('data-modal');
            const modal = document.getElementById(modalId);
            if(modal) {
                modal.style.display = 'block';
                document.body.style.overflow = 'hidden'; 
            }
        });
    });

    closeBtns.forEach(span => {
        span.addEventListener('click', () => {
            const modal = span.closest('.modal');
            if(modal) {
                modal.style.display = 'none';
                document.body.style.overflow = 'auto';
            }
        });
    });

    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxClose = document.querySelector('.lightbox-close');
    const lightboxPrev = document.querySelector('.lightbox-prev');
    const lightboxNext = document.querySelector('.lightbox-next');
    
    let currentGalleryImages = []; 
    let currentIndex = 0; 

    function updateLightboxImage() {
        if (currentGalleryImages.length > 0) {
            const current = currentGalleryImages[currentIndex];
            lightboxImg.src = current.dataset.full || current.src;
            lightboxImg.alt = current.alt;
        }
    }

    document.body.addEventListener('click', function(e) {
        if (e.target.classList.contains('gallery-item')) {
            e.stopPropagation();
            lightbox.style.display = 'flex'; 
            
            const parentGallery = e.target.closest('.gallery-grid, .modal-gallery');
            if (parentGallery) {
                currentGalleryImages = Array.from(parentGallery.querySelectorAll('.gallery-item'));
                currentIndex = currentGalleryImages.indexOf(e.target);
            } else {
                currentGalleryImages = [e.target];
                currentIndex = 0;
            }
            updateLightboxImage();
        }
    });

    function showNextImage() {
        currentIndex++;
        if (currentIndex >= currentGalleryImages.length) currentIndex = 0;
        updateLightboxImage();
    }

    function showPrevImage() {
        currentIndex--;
        if (currentIndex < 0) currentIndex = currentGalleryImages.length - 1;
        updateLightboxImage();
    }

    if (lightboxNext) lightboxNext.addEventListener('click', (e) => { e.stopPropagation(); showNextImage(); });
    if (lightboxPrev) lightboxPrev.addEventListener('click', (e) => { e.stopPropagation(); showPrevImage(); });

    document.addEventListener('keydown', (e) => {
        if (lightbox && lightbox.style.display === 'flex') {
            if (e.key === 'ArrowRight') showNextImage();
            if (e.key === 'ArrowLeft') showPrevImage();
            if (e.key === 'Escape') { lightbox.style.display = 'none'; e.preventDefault(); }
        }
    });

    if (lightboxClose) {
        lightboxClose.addEventListener('click', () => {
            lightbox.style.display = 'none';
        });
    }

    if (lightbox) {
        lightbox.addEventListener('click', (e) => {
            if (e.target === lightbox) {
                lightbox.style.display = 'none';
            }
        });
    }

    // Вікно «Корисна інформація»
    const infoModal = document.getElementById('info-modal');
    if (infoModal) {
        document.querySelector('.info-modal-btn').addEventListener('click', () => infoModal.classList.add('active'));
        infoModal.addEventListener('click', e => {
            if (e.target === infoModal || e.target.closest('.custom-modal-close')) infoModal.classList.remove('active');
        });
    }

    // Escape закриває вікна; фокус переходить у вікно й повертається назад
    let opener = null;
    document.addEventListener('click', e => {
        const btn = e.target.closest('.btn-modal, .btn-dynamic-modal, .info-modal-btn');
        if (!btn) return;
        opener = btn;
        setTimeout(() => {
            const open = [...document.querySelectorAll('.modal, .custom-modal')].find(m => getComputedStyle(m).display !== 'none');
            if (open) open.querySelector('button').focus();
        });
    });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        const open = [...document.querySelectorAll('.modal, .custom-modal')].find(m => getComputedStyle(m).display !== 'none');
        if (!open) return;
        open.querySelector('.close, .custom-modal-close').click();
        if (opener) opener.focus();
    });

    // Кнопка «Назад» (зокрема на телефоні) закриває вікно, а не сайт
    const lightboxEl = document.getElementById('lightbox');
    const layers = [lightboxEl, ...document.querySelectorAll('.modal, .custom-modal')].filter(Boolean);
    const isOpen = el => getComputedStyle(el).display !== 'none';
    const openLayers = new Set();
    let closingByBack = false;
    layers.forEach(layer => {
        layer.setAttribute('role', 'dialog');
        layer.setAttribute('aria-modal', 'true');
        layer.setAttribute('aria-label', layer === lightboxEl ? 'Перегляд фото' : layer.querySelector('h2, h3').textContent.trim());
        new MutationObserver(() => {
            const open = isOpen(layer);
            if (open === openLayers.has(layer)) return;
            if (open) {
                openLayers.add(layer);
                history.pushState({ layer: openLayers.size }, '');
            } else {
                openLayers.delete(layer);
                if (closingByBack) closingByBack = false;
                else if (history.state && history.state.layer) history.back();
            }
            document.body.style.overflow = openLayers.size ? 'hidden' : '';
        }).observe(layer, { attributes: true, attributeFilter: ['style', 'class'] });
    });
    window.addEventListener('popstate', () => {
        const top = layers.find(layer => openLayers.has(layer));
        if (!top || (history.state && history.state.layer >= openLayers.size)) return;
        closingByBack = true;
        top.querySelector('.lightbox-close, .close, .custom-modal-close').click();
    });

    // Фото галереї доступні з клавіатури; натискання на фото картки відкриває її
    const prepareGallery = root => root.querySelectorAll('.gallery-item:not([tabindex])').forEach(img => {
        img.tabIndex = 0;
        img.setAttribute('role', 'button');
    });
    prepareGallery(document);
    const newsContent = document.getElementById('dynamic-news-content');
    if (newsContent) new MutationObserver(() => prepareGallery(newsContent)).observe(newsContent, { childList: true });
    document.addEventListener('keydown', e => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('gallery-item')) {
            e.preventDefault();
            e.target.click();
        }
    });
    document.addEventListener('click', e => {
        const picture = e.target.closest('.card .card-img-container');
        const button = picture && picture.closest('.card').querySelector('button');
        if (button) button.click();
    });

    // Карта й календар Google: лише після згоди відвідувача
    document.querySelectorAll('.btn-embed').forEach(btn => btn.addEventListener('click', () => {
        const box = btn.closest('[data-embed]');
        const frame = document.createElement('iframe');
        frame.src = box.dataset.embed;
        frame.title = box.dataset.title;
        frame.style.cssText = 'border:0;width:100%;height:100%;min-height:450px;display:block';
        frame.allowFullscreen = true;
        box.replaceWith(frame);
    }));
});

/* --- LANGUAGE SWITCHER LOGIC --- */
// Google Translate завантажується лише тоді, коли відвідувач сам обрав німецьку
function googleTranslateElementInit() {
    new google.translate.TranslateElement({ pageLanguage: 'uk', includedLanguages: 'de,uk', autoDisplay: false }, 'google_translate_element');
}
function loadTranslate() {
    const s = document.createElement('script');
    s.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    document.head.appendChild(s);
}

function changeLanguage(lang) {
    if (lang === 'de' && !document.cookie.includes('googtrans=/uk/de') && !window.confirm(
        'Die Übersetzung erfolgt automatisch durch Google Translate. Dabei werden Ihre IP-Adresse und der Seiteninhalt an Google übertragen und ein Cookie gesetzt. Fortfahren?')) return;
    if (lang === 'uk') {
        document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=" + window.location.hostname;
        document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/";
    } else {
        document.cookie = "googtrans=/uk/de; path=/; domain=" + window.location.hostname;
        document.cookie = "googtrans=/uk/de; path=/";
    }

    updateActiveLangBtn(lang);
    const isGerman = (lang === 'de');
    updateGreetingText(isGerman);

    setTimeout(() => {
        window.location.reload();
    }, 100);
}

const observer = new MutationObserver(function(mutations) {
    mutations.forEach(function(mutation) {
        if (mutation.type === "attributes" && mutation.attributeName === "class") {
            const isTranslated = document.documentElement.classList.contains('translated-ltr');
            updateGreetingText(isTranslated);
            
            if(isTranslated) {
                updateActiveLangBtn('de');
            } else {
                updateActiveLangBtn('uk');
            }
        }

        if (document.body.style.top && document.body.style.top !== "0px") {
            document.body.style.setProperty('top', '0px', 'important');
            document.body.style.setProperty('position', 'static', 'important');
        }
    });
});

observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class']
});

observer.observe(document.body, {
    attributes: true,
    attributeFilter: ['style']
});

function updateActiveLangBtn(lang) {
    document.querySelectorAll('.lang-btn').forEach(btn => btn.classList.remove('active-lang'));
    const activeBtn = document.getElementById('btn-' + lang);
    if(activeBtn) activeBtn.classList.add('active-lang');
}

function updateGreetingText(isGerman) {
    const uaText = document.querySelector('.greeting-text-ua');
    const deText = document.querySelector('.greeting-text-de');

    if (uaText && deText) {
        if (isGerman) {
            uaText.style.display = 'none';
            deText.style.display = 'inline';
        } else {
            uaText.style.display = 'inline';
            deText.style.display = 'none';
        }
    }
}

function forceRemoveGoogleBanner() {
    setInterval(() => {
        const banners = document.querySelectorAll('.goog-te-banner-frame');
        banners.forEach(banner => {
            banner.style.display = 'none';
            banner.style.height = '0';
            banner.style.visibility = 'hidden';
        });
        if(document.body.style.top !== '0px') {
             document.body.style.setProperty('top', '0px', 'important');
             document.body.style.setProperty('position', 'static', 'important');
        }
    }, 1000);
}

window.addEventListener('load', function() {
    let isGerman = document.cookie.includes('googtrans=/uk/de') || document.documentElement.classList.contains('translated-ltr');
    
    updateGreetingText(isGerman);
    if(isGerman) {
        updateActiveLangBtn('de');
    } else {
        updateActiveLangBtn('uk');
    }
    if (isGerman) {
        loadTranslate();
        forceRemoveGoogleBanner();
    }
});
