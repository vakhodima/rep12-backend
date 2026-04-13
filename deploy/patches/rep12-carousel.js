// Exercise image carousel + lightbox v2
(function() {
    'use strict';

    // ---- LIGHTBOX ----
    var lightbox = null;
    var lbImages = [];
    var lbIndex = 0;
    var lbScale = 1;
    var lbStartDist = 0;

    function createLightbox() {
        if (lightbox) return;
        lightbox = document.createElement('div');
        lightbox.className = 'r12-lightbox';
        lightbox.innerHTML = [
            '<div class="r12-lb-overlay"></div>',
            '<button class="r12-lb-close">&times;</button>',
            '<button class="r12-lb-arrow r12-lb-prev">&#8249;</button>',
            '<button class="r12-lb-arrow r12-lb-next">&#8250;</button>',
            '<div class="r12-lb-img-wrap"><img class="r12-lb-img" draggable="false"/></div>',
            '<div class="r12-lb-counter"></div>'
        ].join('');
        document.body.appendChild(lightbox);

        lightbox.querySelector('.r12-lb-overlay').onclick = closeLightbox;
        lightbox.querySelector('.r12-lb-close').onclick = closeLightbox;
        lightbox.querySelector('.r12-lb-prev').onclick = function() { lbNav(-1); };
        lightbox.querySelector('.r12-lb-next').onclick = function() { lbNav(1); };

        document.addEventListener('keydown', function(e) {
            if (!lightbox.classList.contains('active')) return;
            if (e.key === 'Escape') closeLightbox();
            if (e.key === 'ArrowLeft') lbNav(-1);
            if (e.key === 'ArrowRight') lbNav(1);
        });

        var wrap = lightbox.querySelector('.r12-lb-img-wrap');
        wrap.addEventListener('wheel', function(e) {
            e.preventDefault();
            lbScale = Math.max(0.5, Math.min(5, lbScale + (e.deltaY > 0 ? -0.3 : 0.3)));
            lightbox.querySelector('.r12-lb-img').style.transform = 'scale(' + lbScale + ')';
        }, { passive: false });

        wrap.addEventListener('touchstart', function(e) {
            if (e.touches.length === 2) {
                lbStartDist = Math.hypot(
                    e.touches[0].clientX - e.touches[1].clientX,
                    e.touches[0].clientY - e.touches[1].clientY
                );
            }
        });
        wrap.addEventListener('touchmove', function(e) {
            if (e.touches.length === 2) {
                e.preventDefault();
                var dist = Math.hypot(
                    e.touches[0].clientX - e.touches[1].clientX,
                    e.touches[0].clientY - e.touches[1].clientY
                );
                lbScale = Math.max(0.5, Math.min(5, lbScale * (dist / lbStartDist)));
                lightbox.querySelector('.r12-lb-img').style.transform = 'scale(' + lbScale + ')';
                lbStartDist = dist;
            }
        }, { passive: false });

        var touchStartX = 0;
        wrap.addEventListener('touchstart', function(e) {
            if (e.touches.length === 1) touchStartX = e.touches[0].clientX;
        });
        wrap.addEventListener('touchend', function(e) {
            if (e.changedTouches.length === 1) {
                var dx = e.changedTouches[0].clientX - touchStartX;
                if (Math.abs(dx) > 60) lbNav(dx < 0 ? 1 : -1);
            }
        });

        var lastTap = 0;
        wrap.addEventListener('touchend', function(e) {
            var now = Date.now();
            if (now - lastTap < 300) {
                lbScale = lbScale > 1.5 ? 1 : 2.5;
                lightbox.querySelector('.r12-lb-img').style.transform = 'scale(' + lbScale + ')';
            }
            lastTap = now;
        });
    }

    function openLightbox(images, index) {
        createLightbox();
        lbImages = images;
        lbIndex = index || 0;
        lbScale = 1;
        lbShow();
        lightbox.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeLightbox() {
        if (!lightbox) return;
        lightbox.classList.remove('active');
        document.body.style.overflow = '';
    }

    function lbNav(dir) {
        lbIndex = (lbIndex + dir + lbImages.length) % lbImages.length;
        lbScale = 1;
        lbShow();
    }

    function lbShow() {
        var img = lightbox.querySelector('.r12-lb-img');
        img.src = lbImages[lbIndex];
        img.style.transform = 'scale(1)';
        lightbox.querySelector('.r12-lb-counter').textContent = (lbIndex + 1) + ' / ' + lbImages.length;
        lightbox.querySelector('.r12-lb-prev').style.display = lbImages.length > 1 ? '' : 'none';
        lightbox.querySelector('.r12-lb-next').style.display = lbImages.length > 1 ? '' : 'none';
    }

    // ---- CAROUSEL for exercise detail page ----
    function enhanceExerciseImages() {
        var root = document.getElementById('react-page-no-shadow-dom');
        if (!root) return;

        // Find exercise images on detail page (MuiCardMedia inside MuiGrid)
        // Extract exercise ID from URL path
        var urlMatch = window.location.pathname.match(/\/exercise\/(\d+)\//);
        if (!urlMatch) return;
        var exId = urlMatch[1];
        var exerciseImgs = root.querySelectorAll('img[class*="MuiCardMedia"][src*="exercise-images/' + exId + '/"]');
        if (exerciseImgs.length === 0) return;

        // Check if already enhanced
        var first = exerciseImgs[0];
        if (first.dataset.r12carousel) return;
        first.dataset.r12carousel = 'true';

        // Collect all image URLs, bust cache to ensure inverted thumbnails
        var imgUrls = [];
        var cacheBuster = '?v=3';
        exerciseImgs.forEach(function(img) {
            var url = img.src.split('?')[0] + cacheBuster;
            imgUrls.push(url);
            img.src = url;
        });

        // Find the common container (MuiBox parent of MuiGrid-container)
        var container = null;
        var el = first.parentElement;
        for (var i = 0; i < 6 && el; i++) {
            if (el.className && el.className.indexOf('MuiBox-root') !== -1) {
                container = el;
                break;
            }
            el = el.parentElement;
        }
        if (!container) return;

        // Add click-to-lightbox on each image
        exerciseImgs.forEach(function(img, i) {
            img.style.cursor = 'zoom-in';
            img.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                openLightbox(imgUrls, i);
            });
        });

        // If multiple images, convert to horizontal carousel
        if (exerciseImgs.length > 1) {
            // Find the MuiGrid-container inside MuiBox
            var gridContainer = container.querySelector('[class*="MuiGrid-container"]');
            if (!gridContainer) return;

            // Make each grid item full-width for carousel
            var gridItems = gridContainer.children;
            for (var j = 0; j < gridItems.length; j++) {
                gridItems[j].style.cssText = 'min-width:100%!important;max-width:100%!important;flex-basis:100%!important;';
                // Make the Paper/image inside fill
                var paper = gridItems[j].querySelector('[class*="MuiPaper"]');
                if (paper) {
                    paper.style.cssText = 'width:100%!important;height:400px!important;border-radius:12px!important;overflow:hidden!important;display:flex!important;align-items:center!important;justify-content:center!important;background:#1e1e20!important;';
                }
                var innerImg = gridItems[j].querySelector('img');
                if (innerImg) {
                    innerImg.style.cssText += 'width:100%!important;height:100%!important;object-fit:contain!important;';
                }
            }

            // Make grid-container horizontal scroll
            gridContainer.style.cssText = 'display:flex!important;flex-wrap:nowrap!important;overflow-x:auto!important;scroll-snap-type:x mandatory!important;-webkit-overflow-scrolling:touch!important;gap:0!important;scrollbar-width:none!important;';

            // Each item snaps
            for (var k = 0; k < gridItems.length; k++) {
                gridItems[k].style.scrollSnapAlign = 'start';
            }

            // Wrap container for nav controls
            var wrapper = document.createElement('div');
            wrapper.className = 'r12-carousel-wrapper';
            container.insertBefore(wrapper, gridContainer);
            wrapper.appendChild(gridContainer);

            // Nav arrows
            var prevBtn = document.createElement('button');
            prevBtn.className = 'r12-carousel-btn r12-carousel-prev';
            prevBtn.innerHTML = '&#8249;';
            prevBtn.onclick = function() {
                gridContainer.scrollBy({ left: -gridContainer.offsetWidth, behavior: 'smooth' });
            };
            var nextBtn = document.createElement('button');
            nextBtn.className = 'r12-carousel-btn r12-carousel-next';
            nextBtn.innerHTML = '&#8250;';
            nextBtn.onclick = function() {
                gridContainer.scrollBy({ left: gridContainer.offsetWidth, behavior: 'smooth' });
            };
            wrapper.appendChild(prevBtn);
            wrapper.appendChild(nextBtn);

            // Counter
            var counter = document.createElement('div');
            counter.className = 'r12-carousel-counter';
            counter.textContent = '1 / ' + exerciseImgs.length;
            wrapper.appendChild(counter);

            // Dot indicators
            var dots = document.createElement('div');
            dots.className = 'r12-carousel-dots';
            for (var d = 0; d < exerciseImgs.length; d++) {
                (function(idx) {
                    var dot = document.createElement('span');
                    dot.className = 'r12-carousel-dot' + (idx === 0 ? ' active' : '');
                    dot.onclick = function() {
                        gridContainer.scrollTo({ left: gridContainer.offsetWidth * idx, behavior: 'smooth' });
                    };
                    dots.appendChild(dot);
                })(d);
            }
            wrapper.appendChild(dots);

            // Scroll handler to update counter/dots
            gridContainer.addEventListener('scroll', function() {
                var idx = Math.round(gridContainer.scrollLeft / gridContainer.offsetWidth);
                counter.textContent = (idx + 1) + ' / ' + exerciseImgs.length;
                var allDots = dots.querySelectorAll('.r12-carousel-dot');
                allDots.forEach(function(dt, i) {
                    dt.classList.toggle('active', i === idx);
                });
            });
        }
    }

    // Also handle exercise overview cards (MuiImageList if exists)
    function enhanceImageList() {
        var lists = document.querySelectorAll('#react-page-no-shadow-dom [class*=MuiImageList-root]');
        lists.forEach(function(list) {
            if (list.dataset.carouselInit) return;
            list.dataset.carouselInit = 'true';
            var items = list.querySelectorAll('[class*=MuiImageListItem]');
            if (items.length === 0) return;
            var imgUrls = [];
            items.forEach(function(item) {
                var img = item.querySelector('img');
                if (img) imgUrls.push(img.src);
            });
            items.forEach(function(item, i) {
                item.style.cursor = 'zoom-in';
                item.addEventListener('click', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    openLightbox(imgUrls, i);
                });
            });
        });
    }

    function enhance() {
        enhanceExerciseImages();
        enhanceImageList();
    }

    // Run on React re-renders
    var reactRoot = document.getElementById('react-page-no-shadow-dom');
    if (reactRoot) {
        new MutationObserver(function() {
            setTimeout(enhance, 500);
        }).observe(reactRoot, { childList: true, subtree: true });
    }
    setTimeout(enhance, 1000);
    setTimeout(enhance, 3000);
})();
