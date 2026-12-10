if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !/[?&]still/.test(location.search))
    document.documentElement.classList.add('anim');
