(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Sticky nav ---------- */
  var nav = document.getElementById("nav");
  function onScroll() {
    nav.classList.toggle("scrolled", window.scrollY > 24);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ---------- Mobile menu ---------- */
  var menuToggle = document.getElementById("menu-toggle");
  var navLinks = document.getElementById("nav-links");

  function closeMenu() {
    navLinks.classList.remove("open");
    menuToggle.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  }

  menuToggle.addEventListener("click", function () {
    var isOpen = navLinks.classList.toggle("open");
    menuToggle.classList.toggle("open", isOpen);
    menuToggle.setAttribute("aria-expanded", String(isOpen));
  });

  navLinks.querySelectorAll("a").forEach(function (link) {
    link.addEventListener("click", closeMenu);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeMenu();
  });

  /* ---------- Stagger groups ---------- */
  document.querySelectorAll("[data-stagger]").forEach(function (group) {
    Array.prototype.forEach.call(group.children, function (child, index) {
      child.setAttribute("data-reveal", "");
      child.style.transitionDelay = index * 100 + "ms";
    });
  });

  /* ---------- Scroll reveal ---------- */
  var revealEls = document.querySelectorAll("[data-reveal]");
  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealEls.forEach(function (el) { el.classList.add("revealed"); });
  } else {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("revealed");
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14, rootMargin: "0px 0px -40px 0px" });
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  }

  /* ---------- Active nav highlighting ---------- */
  var sectionIds = ["how", "pricing", "reviews", "faq"];
  var navMap = {};
  sectionIds.forEach(function (id) {
    navMap[id] = navLinks.querySelector('a[href="#' + id + '"]');
  });

  if ("IntersectionObserver" in window) {
    var sectionObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var link = navMap[entry.target.id];
        if (!link) return;
        if (entry.isIntersecting) {
          Object.keys(navMap).forEach(function (key) {
            if (navMap[key]) navMap[key].classList.remove("active");
          });
          link.classList.add("active");
        }
      });
    }, { rootMargin: "-35% 0px -55% 0px" });

    sectionIds.forEach(function (id) {
      var section = document.getElementById(id);
      if (section) sectionObserver.observe(section);
    });
  }

  /* ---------- Pricing toggle ---------- */
  var toggleButtons = document.querySelectorAll(".toggle-btn");
  var amounts = document.querySelectorAll(".amount");
  var pers = document.querySelectorAll(".per");
  var priceNotes = document.querySelectorAll(".price-note");
  var yearlyNotes = [
    "One 12oz bag monthly, billed $144/year.",
    "Two 12oz bags monthly, billed $269/year.",
    "Four 12oz bags monthly, billed $499/year."
  ];
  var monthlyNotes = [
    "One 12oz bag, delivered monthly.",
    "Two 12oz bags, delivered monthly.",
    "Four 12oz bags, delivered monthly."
  ];

  function animateNumber(el, target) {
    var start = parseInt(el.textContent, 10) || 0;
    if (reduceMotion || start === target) {
      el.textContent = target;
      return;
    }
    var duration = 380;
    var startTime = null;
    function step(timestamp) {
      if (!startTime) startTime = timestamp;
      var progress = Math.min((timestamp - startTime) / duration, 1);
      var eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = Math.round(start + (target - start) * eased);
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function setBilling(mode) {
    toggleButtons.forEach(function (btn) {
      var active = btn.getAttribute("data-billing") === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    amounts.forEach(function (el) {
      animateNumber(el, parseInt(el.getAttribute("data-" + mode), 10));
    });

    pers.forEach(function (el) {
      el.textContent = mode === "monthly" ? "/mo" : "/yr";
    });

    priceNotes.forEach(function (el, index) {
      el.textContent = mode === "monthly" ? monthlyNotes[index] : yearlyNotes[index];
    });
  }

  toggleButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      setBilling(btn.getAttribute("data-billing"));
    });
  });

  /* ---------- FAQ accordion ---------- */
  var faqItems = document.querySelectorAll(".faq-item");

  function closeFaq(item) {
    item.classList.remove("open");
    item.querySelector(".faq-q").setAttribute("aria-expanded", "false");
    item.querySelector(".faq-a").style.maxHeight = "0px";
  }

  faqItems.forEach(function (item) {
    var button = item.querySelector(".faq-q");
    var panel = item.querySelector(".faq-a");

    button.addEventListener("click", function () {
      var wasOpen = item.classList.contains("open");
      faqItems.forEach(closeFaq);
      if (!wasOpen) {
        item.classList.add("open");
        button.setAttribute("aria-expanded", "true");
        panel.style.maxHeight = panel.scrollHeight + "px";
      }
    });
  });

  window.addEventListener("resize", function () {
    faqItems.forEach(function (item) {
      if (item.classList.contains("open")) {
        var panel = item.querySelector(".faq-a");
        panel.style.maxHeight = panel.scrollHeight + "px";
      }
    });
  });

  /* ---------- Toast ---------- */
  var toast = document.getElementById("toast");
  var toastTimer = null;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove("show");
    }, 4200);
  }

  document.querySelectorAll("[data-plan]").forEach(function (link) {
    link.addEventListener("click", function () {
      showToast(link.getAttribute("data-plan") + " selected — this is a demo, so no checkout (or coffee) is wired up. Enjoy the design!");
    });
  });

  var ctaButton = document.getElementById("cta-button");
  ctaButton.addEventListener("click", function () {
    showToast("Pick a plan below and we'll pretend to get your mornings sorted.");
  });

  /* ---------- Newsletter ---------- */
  var newsletter = document.getElementById("newsletter");
  var formNote = document.getElementById("form-note");

  newsletter.addEventListener("submit", function (event) {
    event.preventDefault();
    var email = document.getElementById("email");
    if (!email.value) return;
    formNote.textContent = "You're on the list — welcome to the roastery. (Demo only; no emails will be sent.)";
    formNote.classList.add("success");
    newsletter.querySelector("button").textContent = "Joined";
    email.value = "";
    email.disabled = true;
    newsletter.querySelector("button").disabled = true;
  });

  /* ---------- Hero parallax ---------- */
  var hero = document.querySelector(".hero");
  var art = document.querySelector(".hero-art-inner");
  if (!reduceMotion && window.matchMedia("(pointer: fine)").matches) {
    hero.addEventListener("pointermove", function (event) {
      var rect = hero.getBoundingClientRect();
      var x = (event.clientX - rect.left) / rect.width - 0.5;
      var y = (event.clientY - rect.top) / rect.height - 0.5;
      art.style.transform = "translate(" + x * 16 + "px, " + y * 12 + "px)";
    });
    hero.addEventListener("pointerleave", function () {
      art.style.transform = "";
    });
  }

  /* ---------- Footer year ---------- */
  document.getElementById("year").textContent = new Date().getFullYear();
})();