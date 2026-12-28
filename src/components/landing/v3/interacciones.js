// Interacciones exclusivas de la portada. Nunca escriben en el store de la app.
export function montar(root) {
  const abort = new AbortController();
  const listen = (el, event, fn, opts = {}) =>
    el.addEventListener(event, fn, {
      ...opts,
      signal: abort.signal,
    });
  const $ = (s) => root.querySelector(s),
    all = (s) => Array.from(root.querySelectorAll(s));
  const canvas = $("#card"),
    ctx = canvas.getContext("2d"),
    modal = $("dialog[aria-labelledby=title]"),
    motion = !matchMedia("(prefers-reduced-motion:reduce)").matches;
  const colors = [
    ["Miel", "#efb85f", "#ffcc75", "#3c1e10"],
    ["Salvia", "#a3c7a9", "#c3d8b9", "#152f23"],
    ["Rosa", "#e6a9b6", "#ffcbd0", "#552035"],
    ["Cielo", "#9abae0", "#b3d0ec", "#122c50"],
    ["Lavanda", "#b7a4de", "#d1c3f3", "#34204b"],
  ];
  const defaults = [
    {
      name: "Café Nogal",
      sub: "CAFÉ DE ESPECIALIDAD",
      color: 0,
      n: 8,
      fill: 6,
      prize: "Un café gratis",
    },
    {
      name: "Don Bruno",
      sub: "BARBERÍA",
      color: 1,
      n: 5,
      fill: 3,
      prize: "Un corte gratis",
    },
    {
      name: "Casa Lila",
      sub: "ESTUDIO DE BELLEZA",
      color: 2,
      n: 6,
      fill: 4,
      prize: "Un retoque gratis",
    },
    {
      name: "Casa Flora",
      sub: "FLORERÍA",
      color: 2,
      n: 6,
      fill: 4,
      prize: "Un ramo de temporada",
    },
    {
      name: "Agua Azul",
      sub: "AUTOLAVADO",
      color: 3,
      n: 5,
      fill: 3,
      prize: "Un lavado gratis",
    },
    {
      name: "Brillo Studio",
      sub: "DETALLADO AUTOMOTRIZ",
      color: 4,
      n: 4,
      fill: 2,
      prize: "Sellado de cristales",
    },
  ];
  let profiles = defaults.map((x) => ({
      ...x,
    })),
    cur = 0,
    p = profiles[cur];
  try {
    const data = JSON.parse(localStorage.getItem("cadencia.landing.v3"));
    if (
      Array.isArray(data?.profiles) &&
      data.profiles.every(
        (s) =>
          s &&
          typeof s.name === "string" &&
          typeof s.prize === "string" &&
          typeof s.sub === "string" &&
          Number.isInteger(s.color) &&
          colors[s.color] &&
          Number.isInteger(s.n) &&
          s.n >= 4 &&
          s.n <= 10 &&
          Number.isInteger(s.fill) &&
          s.fill >= 0 &&
          s.fill <= s.n,
      ) &&
      data.profiles.length === defaults.length &&
      Number.isInteger(data.cur) &&
      defaults[data.cur]
    ) {
      profiles = data.profiles;
      cur = data.cur;
      p = profiles[cur];
    }
  } catch {
    /* almacenamiento no disponible */
  }
  const logos = defaults.map(() => null);
  const images = [new Image(), new Image(), new Image()];
  const cardArt = [
    "/cadencia-landing/cafe.jpg",
    "/cadencia-landing/pair.jpg",
    "/cadencia-landing/mas.jpg",
  ];
  images.forEach((im, i) => (im.src = cardArt[i]));
  const bg = document.createElement("canvas");
  bg.width = 1600;
  bg.height = 976;
  let keyed = "";
  function art() {
    const c = bg.getContext("2d", {
        willReadFrequently: true,
      }),
      img = images[cur >= 3 ? 2 : cur ? 1 : 0];
    if (!img.decoded) return false;
    const key = cur + "-" + p.color;
    if (key === keyed) return true;
    const top = cur === 2 ? img.naturalHeight / 2 + 3 : 1;
    const height = cur ? img.naturalHeight / 2 - 6 : img.naturalHeight - 2;
    const move = cur ? 178 : 92;
    if (cur >= 3) {
      const n = img.naturalWidth / 3;
      c.fillStyle = "#fbf0de";
      c.fillRect(0, 0, 1600, 976);
      c.drawImage(
        img,
        n * 1.73,
        img.naturalHeight / 2 + 10,
        n * 0.22,
        n * 0.13,
        0,
        0,
        1600,
        976,
      );
      c.drawImage(
        img,
        (cur - 3) * n + 4,
        img.naturalHeight / 2 + 6,
        n - 8,
        img.naturalHeight / 2 - 12,
        838,
        100,
        752,
        752,
      );
    } else {
      c.drawImage(img, 0, top, img.naturalWidth, height, move, 0, 1600, 976);
      c.drawImage(img, 0, top, img.naturalWidth * 0.32, height, 0, 0, 512, 976);
    }
    const a = c.getImageData(0, 0, 1600, 976),
      d = a.data;
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const paper = rgb(colors[p.color][2]),
      ink = rgb(colors[p.color][3]);
    const cutoff = [196, 216, 204, 240, 240, 240][cur];
    for (let i = 0; i < d.length; i += 4) {
      const lum = d[i] * 0.25 + d[i + 1] * 0.6 + d[i + 2] * 0.15;
      const t = Math.min(1.22, Math.max(0, (lum - 26) / (cutoff - 26)));
      for (let k = 0; k < 3; k++) d[i + k] = ink[k] + (paper[k] - ink[k]) * t;
    }
    c.putImageData(a, 0, 0);
    const sheen = c.createLinearGradient(0, 0, 380, 1030);
    sheen.addColorStop(0, "#fffae555");
    sheen.addColorStop(0.5, "#fff8dd00");
    sheen.addColorStop(1, "#81400322");
    c.fillStyle = sheen;
    c.fillRect(0, 0, 1600, 976);
    keyed = key;
    return true;
  }
  function fit(t, x, y, max, size, font, weight = "500", spacing = 0) {
    ctx.letterSpacing = spacing + "px";
    ctx.font = weight + " " + size + "px " + font;
    ctx.fillText(t, x, y, max);
    ctx.letterSpacing = "0px";
  }
  function icon(x, y, k, ink, pen = ctx) {
    pen.save();
    pen.translate(x, y);
    pen.scale(k, k);
    pen.fillStyle = ink;
    pen.strokeStyle = ink;
    pen.lineWidth = 5;
    pen.lineCap = "round";
    pen.lineJoin = "round";
    if (cur === 0) {
      pen.rotate(0.59);
      pen.fill(
        new Path2D(
          "M-1 -29C-27 -26 -30 23 -3 29 C-13 7 10 -11 -1 -29M4 -29C30 -23 26 25 2 29 C-9 9 15 -12 4 -29",
        ),
      );
    } else if (cur === 1) {
      pen.lineWidth = 4;
      for (let j of [-1, 1]) {
        pen.save();
        pen.scale(j, 1);
        pen.beginPath();
        pen.arc(13, 17, 8, 0, Math.PI * 2);
        pen.stroke();
        pen.stroke(new Path2D("M8 10L-18 -24"));
        pen.restore();
      }
    } else if (cur === 4) {
      pen.fill(
        new Path2D(
          "M0 -31C-10 -14 -22 -3 -22 8A22 22 0 0 0 22 8C22 -3 10 -14 0 -31Z",
        ),
      );
    } else if (cur === 5) {
      pen.fill(
        new Path2D(
          "M-4 -29Q-2 0 23 2Q-2 5 -4 30Q-7 5 -30 2Q-7 0 -4 -29M20 -31L23 -21L33 -18L23 -15L20 -5L17 -15L7 -18L17 -21Z",
        ),
      );
    } else {
      for (let i = 0; i < 6; i++) {
        pen.rotate(Math.PI / 3);
        pen.beginPath();
        pen.ellipse(0, 17, 6.6, 12, 0, 0, Math.PI * 2);
        pen.fill();
      }
    }
    pen.restore();
  }
  function draw(demo = false) {
    if (!art()) return;
    const ink = colors[p.color][3],
      paper = colors[p.color][2],
      name = p.name.trim() || "Tu negocio",
      reward = p.prize.trim() || "Tu premio";
    ctx.drawImage(bg, 0, 0);
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    const logo = demo ? null : logos[cur];
    if (logo) {
      const f = Math.min(154 / logo.width, 115 / logo.height);
      ctx.drawImage(logo, 98, 49, logo.width * f, logo.height * f);
    } else {
      fit(p.sub, 100, 139, 755, 34, "Arial", "bold", 6);
    }
    let words = name.split(" "),
      long = name.length > 14 && words.length > 1;
    if (long) {
      let index = 1;
      while (
        index < words.length - 1 &&
        words.slice(0, index).join(" ").length < name.length * 0.4
      )
        index++;
      fit(
        words.slice(0, index).join(" "),
        90,
        264,
        756,
        109,
        "Georgia,serif",
        "bold",
        -5,
      );
      fit(
        words.slice(index).join(" "),
        90,
        373,
        758,
        109,
        "Georgia,serif",
        "bold",
        -5,
      );
    } else
      fit(
        name,
        90,
        322,
        774,
        154,
        cur === 1 ? "Impact,Arial,sans-serif" : "Georgia,serif",
        "bold",
        -7,
      );
    const columns = Math.ceil(p.n / 2),
      size = columns === 5 ? 60 : 68,
      step = columns === 5 ? 156 : 184;
    for (let i = 0; i < p.n; i++) {
      const x = 100 + size + (i % columns) * step,
        y = 499 + Math.floor(i / columns) * 170;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      if (i < p.fill) {
        ctx.fillStyle = ink;
        ctx.fill();
        icon(x, y, size / 43, paper);
      } else {
        ctx.lineWidth = 4;
        ctx.setLineDash([9, 10]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.fillStyle = ink;
    const won = p.fill >= p.n;
    fit(
      won ? "¡Premio desbloqueado!" : p.fill + " de " + p.n + " sellos",
      99,
      846,
      740,
      55,
      "Arial",
      "bold",
      -1.6,
    );
    fit(reward, 100, 909, 732, 46, "Arial", "500", -0.5);
    if (demo) return;
    $("#large").getContext("2d").drawImage(canvas, 0, 0);
    const summary = name + ", " + p.fill + " de " + p.n + " sellos. " + reward;
    canvas.setAttribute("aria-label", summary);
    $("#large").setAttribute("aria-label", summary);
    $("#status").textContent = summary;
    $("#add").textContent = won ? "Reiniciar" : "Añadir sello";
    $("#sign").setAttribute("href", won ? "#redo" : "#plus");
  }
  function update() {
    all(".modes button").forEach((b, i) =>
      b.setAttribute("aria-pressed", i === cur),
    );
    all(".shades button").forEach((b, i) =>
      b.setAttribute("aria-pressed", i === p.color),
    );
    $("#count").textContent = p.n;
    $("#minus").disabled = p.n <= 4;
    $("#more").disabled = p.n >= 10;
    $("#upload").textContent = logos[cur] ? "Quitar logo" : "+ Subir logo";
    draw();
    try {
      localStorage.setItem(
        "cadencia.landing.v3",
        JSON.stringify({
          cur,
          profiles,
        }),
      );
    } catch {
      /* almacenamiento no disponible */
    }
  }
  function choose(i, animate = true) {
    cur = i;
    p = profiles[i];
    $("#name").value = p.name;
    $("#reward").value = p.prize;
    update();
    if (animate && motion && document.visibilityState === "visible")
      (modal.open ? $("#large") : $(".pass")).animate(
        [
          {
            opacity: 0.45,
            scale: ".97",
          },
          {
            opacity: 1,
            scale: "1",
          },
        ],
        {
          duration: 330,
        },
      );
  }
  function adjust(n) {
    p.n = Math.min(10, Math.max(4, p.n + n));
    p.fill = Math.min(p.fill, p.n - 1);
    update();
  }
  function stamp() {
    const reset = p.fill === p.n;
    p.fill = reset ? 0 : p.fill + 1;
    update();
    if (!motion || document.visibilityState !== "visible") return;
    $(".pass").animate(
      [
        {
          scale: "1",
        },
        {
          scale: ".974",
        },
        {
          scale: "1.012",
        },
        {
          scale: "1",
        },
      ],
      {
        duration: 350,
      },
    );
    if (p.fill === p.n)
      for (let i = 0; i < 38; i++) {
        const a = document.createElement("i");
        a.className = "speck";
        a.style.cssText =
          "--dx:" +
          (-Math.random() * 330 + 68) +
          "px;--dy:" +
          (-Math.random() * 340 + 38) +
          "px;background:" +
          colors[i % 5][1];
        $(".stage").append(a);
        setTimeout(() => a.remove(), 1150);
      }
  }
  colors.forEach(([label, chip], i) => {
    const b = document.createElement("button");
    b.style.setProperty("--chip", chip);
    b.setAttribute("aria-label", label);
    b.title = label;
    b.onclick = () => {
      p.color = i;
      update();
    };
    $(".shades").append(b);
  });
  $("#name").oninput = (e) => {
    p.name = e.target.value;
    update();
  };
  $("#reward").oninput = (e) => {
    p.prize = e.target.value;
    update();
  };
  function showEditor() {
    $("#detail").append($(".panel"));
    modal.showModal();
    $("#name").focus({
      preventScroll: true,
    });
    $("#name").select();
  }
  $("#design").onclick = showEditor;
  modal.onclose = () => $("#slot").append($(".panel"));
  $("#upload").onclick = () => {
    if (logos[cur]) {
      logos[cur] = null;
      update();
    } else $("#logo").click();
  };
  $("#logo").onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file),
      img = new Image(),
      selected = cur;
    img.onload = () => {
      logos[selected] = img;
      URL.revokeObjectURL(url);
      update();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      alert("Elige una imagen PNG, JPG o WebP.");
    };
    img.src = url;
    e.target.value = "";
  };
  function makePNG() {
    return canvas.toDataURL("image/png");
  }
  $("#openImage").onclick = () => {
    const pic = new Image();
    pic.src = makePNG();
    pic.alt = "Tarjeta personalizada";
    $("#outImage").replaceChildren(pic);
    $("#png").showModal();
  };
  $("#save").onclick = () => {
    canvas.toBlob((blob) => {
      if (!blob) {
        $("#openImage").click();
        return;
      }
      const url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = "Cadencia-" + (p.name.trim() || "tarjeta") + ".png";
      modal.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }, "image/png");
  };
  const stage = $(".stage");
  if (motion && matchMedia("(hover:hover)").matches) {
    stage.onpointermove = (e) => {
      let r = stage.getBoundingClientRect();
      $(".pass").style.transform =
        "rotateZ(-6deg) rotateY(" +
        (-9 + 14 * ((e.clientX - r.left) / r.width - 0.5)) +
        "deg) rotateX(" +
        (6 - 13 * ((e.clientY - r.top) / r.height - 0.5)) +
        "deg)";
    };
    stage.onpointerleave = () => ($(".pass").style.transform = "");
  }
  $(".menu").onclick = () =>
    $(".menu").setAttribute(
      "aria-expanded",
      $("#nav").classList.toggle("open"),
    );
  listen(document, "keydown", (e) => {
    if (e.key === "Escape") {
      $("#nav").classList.remove("open");
      $(".menu").setAttribute("aria-expanded", false);
    }
  });
  choose(cur, false);
  images.forEach((img) =>
    img.decode().then(() => {
      if (abort.signal.aborted) return;
      img.decoded = true;
      draw();
      if (preview.open) refreshPass();
    }),
  );
  const sectors = [
    [
      "Cafetería",
      "Un café gratis al juntar 8 sellos",
      "Un sello por bebida. El menú y el Wi-Fi están en la misma página que la tarjeta.",
      "Si pasan 10 días sin una visita, invita al cliente a completar sus sellos.",
    ],
    [
      "Barbería",
      "Un corte gratis al juntar 5 sellos",
      "Suma una visita por cada corte. Deja tus servicios y precios a la vista.",
      "A las cuatro semanas, recuérdale que puede reservar su siguiente corte.",
    ],
    [
      "Estética",
      "Un retoque después de 6 visitas",
      "Premia la constancia y muestra tus servicios de uñas, pestañas o cabello.",
      "Después de tres semanas, sugiere a tu clienta que agende su retoque.",
    ],
    [
      "Florería",
      "Un ramo de temporada tras 6 compras",
      "Suma un sello por pedido, ya sea un arreglo grande o un detalle para regalar.",
      "Antes de una fecha especial, comparte las flores de temporada con quien quiera recibir noticias.",
    ],
    [
      "Autolavado",
      "Un lavado gratis después de 5 visitas",
      "Registra un sello por lavado y deja tus paquetes y horarios a la vista.",
      "Si pasan tres semanas, invita al cliente a aprovechar los sellos que lleva.",
    ],
    [
      "Detailer",
      "Sellado de cristales al completar 4 servicios",
      "Premia el mantenimiento de cada auto. Muestra los servicios de pulido, interiores y protección.",
      "Cuando se acerque la fecha de mantenimiento acordada, ofrece al cliente una nueva cita.",
    ],
    [
      "Restaurante",
      "Un postre a cambio de puntos",
      "El cliente gana puntos según su consumo y los canjea por un postre de la casa.",
      "Cuando tenga puntos suficientes, invítalo a volver por su postre.",
    ],
    [
      "Gimnasio",
      "Una clase para compartir",
      "Lleva el control de las sesiones de cada paquete. Al completarlo, el cliente gana un pase para un amigo.",
      "Si lleva una semana sin entrenar, envíale los horarios de las próximas clases.",
    ],
    [
      "Consultorio",
      "Paquetes de sesiones",
      "Tu equipo registra cada sesión y el cliente puede consultar cuántas le quedan.",
      "Da seguimiento según la fecha que indique el profesional.",
    ],
  ];
  const gallery = $(".gallery"),
    caseBox = $("#case");
  let selection = 0,
    chosen = false;
  function contact(i) {
    if (i !== cur) {
      $("#include").checked = false;
      $(".attach").hidden = true;
    }
    if (i != null) {
      $("#sector").value = sectors[i][0];
      chosen = true;
    }
    if (
      !$("#shop").value &&
      p.name !== defaults[cur].name &&
      (i === cur || i == null)
    )
      $("#shop").value = p.name;
    $("#contacto").scrollIntoView();
  }
  sectors.forEach(([s, title], i) => {
    $("#sector").add(new Option(s, s));
    const b = document.createElement("button");
    b.className = "example";
    b.innerHTML =
      '<span class="gphoto" style="--pos:' +
      ["0%", "50%", "100%"][i % 3] +
      " " +
      (i > 5 ? "100%" : "0%") +
      '"></span><span class="exampleTitle">' +
      s +
      '<svg><use href="#arrow"/></svg></span><span>' +
      title +
      "</span>";
    if (i >= 3 && i <= 5) {
      b.firstElementChild.classList.add("newpic");
      b.firstElementChild.style.setProperty(
        "--pos",
        ["0% 0%", "50% 0%", "100% 0%"][i - 3],
      );
    }
    b.onclick = () => {
      selection = i;
      $("#caseTitle").textContent = s;
      $(".scenario").innerHTML =
        "<h3>" +
        title +
        "</h3><p>" +
        offer +
        "</p><h3>Cuándo contactar</h3><p>" +
        follow +
        "</p>";
      $("#template").hidden = i > 5;
      caseBox.showModal();
    };
    gallery.append(b);
  });
  $("#sector").add(new Option("Otro", "Otro"));
  $("#sector").value = sectors[cur][0];
  $("#sector").onchange = () => {
    chosen = true;
    if ($("#sector").value !== sectors[cur][0]) {
      $("#include").checked = false;
      $(".attach").hidden = true;
    }
  };
  $("#useCase").onclick = () => {
    caseBox.close();
    contact(selection);
  };
  $("#template").onclick = () => {
    caseBox.close();
    choose(selection);
    showEditor();
  };
  $("#bring").onclick = () => {
    modal.close();
    $("#shop").value = p.name === defaults[cur].name ? "" : p.name;
    $(".attach").hidden = false;
    $("#include").checked = true;
    contact(cur);
  };
  const railUpdate = () => {
    const max = gallery.scrollWidth - gallery.clientWidth,
      width = gallery.clientWidth / gallery.scrollWidth;
    $(".rail div").style.width = width * 100 + "%";
    $(".rail div").style.transform =
      "translateX(" + (gallery.scrollLeft / gallery.clientWidth) * 100 + "%)";
    $("#prev").disabled = gallery.scrollLeft < 3;
    $("#next").disabled = gallery.scrollLeft > max - 3;
  };
  listen(gallery, "scroll", railUpdate, {
    passive: true,
  });
  listen(window, "resize", railUpdate);
  railUpdate();
  ["#prev", "#next"].forEach(
    (id, i) =>
      ($(id).onclick = () =>
        gallery.scrollBy({
          left:
            (i ? 1 : -1) *
            (gallery.children[1].offsetLeft - gallery.children[0].offsetLeft),
          behavior: motion ? "smooth" : "instant",
        })),
  );
  let demoCount = 6;
  const roles = all(".roles button"),
    mobilePhones = matchMedia("(max-width: 870px)");
  function role(i) {
    roles.forEach((b, k) => {
      b.setAttribute("aria-pressed", k === i);
      all(".role")[k].classList.toggle("active", k === i);
    });
  }
  roles.forEach((b, i) => (b.onclick = () => role(i)));
  function sampleCard() {
    if (!images[0].decoded) return;
    const initial = cur,
      myP = p;
    cur = 0;
    p = {
      ...defaults[0],
      fill: demoCount,
    };
    draw(true);
    $("#tiny").getContext("2d").drawImage(canvas, 0, 0, 960, 586);
    cur = initial;
    p = myP;
    draw();
  }
  images[0].decode().then(() => {
    if (abort.signal.aborted) return;
    images[0].decoded = true;
    sampleCard();
  });
  function renderDemo() {
    let v = demoCount - 6;
    sampleCard();
    $("#leftCount").textContent =
      v === 0
        ? "Te faltan 2 sellos"
        : v === 1
          ? "Te falta un sello"
          : "¡Café gratis!";
    $("#leftSub").textContent =
      v === 2
        ? "Muestra tu tarjeta en caja."
        : "Junta 8 y disfruta un café gratis.";
    $(".meter i").style.width = (demoCount / 8) * 100 + "%";
    $("#tally").textContent = demoCount + " / 8";
    $("#visits").textContent = 24 + v;
    $("#returns").textContent = 16 + v;
    $("#reason").textContent = [
      "Hace 10 días que no viene.",
      "Le falta un sello para su café.",
      "Ya puede canjear su premio.",
    ][v];
    $("#message").textContent = [
      "¡Hola, Sofía! ¿Se te antoja tu latte de siempre?",
      "¡Hola, Sofía! Ya casi llegas. Con tu próxima visita completas tu tarjeta.",
      "¡Sofía, ya tienes un café gratis! Muestra tu tarjeta cuando vuelvas.",
    ][v];
    $("#register").disabled = v === 2;
    $("#register").innerHTML =
      v === 2
        ? "Tarjeta completa ✓"
        : (v === 0 ? "Sumar un sello" : "Otra visita") +
          ' <svg><use href="#plus"/></svg>';
    $("#buy").textContent =
      v === 2 ? "Ver resumen del dueño" : "Pasar a caja →";
    $("#log").textContent = [
      "Simulación con datos de ejemplo.",
      "Sello registrado. Prueba otra visita para completar la tarjeta.",
      "¡Sofía ganó su café! Mira el mensaje que puedes enviarle.",
    ][v];
  }
  $("#register").onclick = () => {
    if (demoCount < 8) {
      demoCount++;
      renderDemo();
      if (mobilePhones.matches) role(0);
    }
  };
  $("#reset").onclick = () => {
    demoCount = 6;
    renderDemo();
    role(0);
  };
  $("#buy").onclick = () => {
    let i = demoCount === 8 ? 2 : 1;
    role(i);
    if (!mobilePhones.matches) {
      let el = i === 1 ? $("#register") : $("#compose");
      el.focus({
        preventScroll: true,
      });
      if (motion)
        el.animate(
          [
            {
              scale: 1,
            },
            {
              scale: 1.08,
            },
            {
              scale: 1,
            },
          ],
          {
            duration: 450,
          },
        );
    }
  };
  $("#compose").onclick = () => {
    $("blockquote").textContent = $("#message").textContent;
    $("#messageView").showModal();
  };
  function closeMenu() {
    $("#nav").classList.remove("open");
    $(".menu").setAttribute("aria-expanded", "false");
  }
  listen(document, "click", (e) => {
    if (!e.target.closest(".menu")) closeMenu();
  });
  all('a[href="#contacto"]').forEach((a) =>
    listen(a, "click", () => {
      if (a.dataset.plan) $("#plan").value = a.dataset.plan;
      if (a.dataset.sector) {
        $("#include").checked = false;
        $(".attach").hidden = true;
        $("#sector").value = a.dataset.sector;
        chosen = true;
      }
      if (!chosen) $("#sector").value = sectors[cur][0];
      if (
        !$("#shop").value &&
        p.name !== defaults[cur].name &&
        $("#sector").value === sectors[cur][0]
      )
        $("#shop").value = p.name;
    }),
  );
  const sections = all('#nav a[href^="#"]').map((a) => $(a.hash));
  function active() {
    let current = sections
      .filter((s) => s.getBoundingClientRect().top < innerHeight * 0.42)
      .pop();
    if ($("#contacto").getBoundingClientRect().top < innerHeight * 0.45)
      current = null;
    all("#nav a").forEach((a) => {
      if (current && a.hash === "#" + current.id)
        a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
    $(".bar").classList.toggle("scrolled", scrollY > 20);
  }
  listen(window, "scroll", active, {
    passive: true,
  });
  active();
  all("dialog").forEach((d) =>
    listen(d, "click", (e) => {
      if (e.target === d) {
        const r = d.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        )
          d.close();
      }
    }),
  );
  const msg = $("#bodyMail");
  function makeLink() {
    $("#sendMail").href =
      "mailto:soporte@appcadencia.com?subject=" +
      encodeURIComponent("Llamada de 15 minutos · " + $("#shop").value.trim()) +
      "&body=" +
      encodeURIComponent(msg.value);
  }
  msg.oninput = makeLink;
  $("#lead").onsubmit = (e) => {
    e.preventDefault();
    if (!$("#shop").value.trim()) {
      $("#shop").value = "";
      $("#shop").reportValidity();
      return;
    }
    let lines = [
      "¡Hola, Cadencia!",
      "Me gustaría agendar una llamada de 15 minutos para conocer el programa de lealtad.",
      "",
      "Negocio: " + $("#shop").value.trim(),
      "Giro: " + $("#sector").value,
      "Plan: " + $("#plan").value,
    ];
    if ($("#when").value.trim())
      lines.push("Horario de preferencia: " + $("#when").value.trim());
    if ($("#include").checked && $("#sector").value === sectors[cur][0])
      lines.push(
        "Mi diseño: " +
          p.n +
          " sellos, color " +
          colors[p.color][0].toLowerCase() +
          ". Premio: " +
          (p.prize || "por definir") +
          ".",
      );
    lines.push("", "¿Me confirman un horario por correo? ¡Gracias!");
    msg.value = lines.join("\n");
    makeLink();
    $("#copyStatus").textContent =
      "El horario queda pendiente hasta recibir confirmación.";
    $("#letter").showModal();
  };
  $("#copyText").onclick = async () => {
    msg.select();
    try {
      await navigator.clipboard.writeText(msg.value);
      $("#copyStatus").textContent = "Mensaje copiado.";
    } catch {
      $("#copyStatus").textContent = document.execCommand("copy")
        ? "Mensaje copiado."
        : "Copia el texto seleccionado en tu correo.";
    }
  };
  const preview = $("#previewWallet");
  function openWallet() {
    refreshPass();
    preview.showModal();
    preview.scrollTop = 0;
  }
  $("#showWallet").onclick = openWallet;
  $("#insideWallet").onclick = openWallet;
  $("#wEdit").onclick = () => {
    preview.close();
    if (!modal.open) showEditor();
    else modal.scrollTop = 0;
  };
  $("#wAdd").onclick = () => {
    stamp();
    refreshPass();
  };
  function refreshPass() {
    const [, , paper, ink] = colors[p.color];
    const pass = $(".wPass");
    pass.style.setProperty("--paper", paper);
    pass.style.setProperty("--tone", ink);
    $("#wName").textContent = p.name.trim() || "Tu negocio";
    $("#wCount").textContent = p.fill + "/" + p.n;
    $("#wReward").textContent = p.prize.trim() || "Tu premio";
    $("#wUnit").textContent = [
      "Sellos",
      "Cortes",
      "Visitas",
      "Compras",
      "Lavados",
      "Servicios",
    ][cur];
    $("#wAdd").textContent = p.fill === p.n ? "Reiniciar" : "Sumar sello";
    const image = logos[cur],
      l = $("#wLogo").getContext("2d");
    l.clearRect(0, 0, 120, 120);
    if (image) {
      const z = 120 / Math.max(image.width, image.height);
      l.drawImage(
        image,
        (120 - image.width * z) / 2,
        (120 - image.height * z) / 2,
        image.width * z,
        image.height * z,
      );
    } else {
      l.fillStyle = ink;
      l.beginPath();
      l.arc(60, 60, 57, 0, Math.PI * 2);
      l.fill();
      icon(60, 60, 1.35, paper, l);
    }
    const c = $("#wStrip").getContext("2d");
    c.fillStyle = ink;
    c.fillRect(0, 0, 1125, 432);
    if (keyed === cur + "-" + p.color) {
      c.globalAlpha = 0.16;
      c.drawImage(bg, 859, 20, 741, 918, 640, -130, 550, 680);
      c.globalAlpha = 1;
      const fade = c.createLinearGradient(640, 0, 990, 0);
      fade.addColorStop(0, ink);
      fade.addColorStop(1, ink + "00");
      c.fillStyle = fade;
      c.fillRect(640, 0, 350, 432);
    }
    const cols = p.n > 8 ? Math.ceil(p.n / 2) : p.n,
      dx = Math.min(203, 978 / cols);
    for (let j = 0; j < p.n; j++) {
      let row = Math.floor(j / cols),
        amount = Math.min(p.n - row * cols, cols);
      let x = 562 + ((j % cols) - (amount - 1) / 2) * dx,
        y = p.n > 8 ? 98 + row * 153 : 170;
      const filled = j < p.fill;
      c.save();
      c.translate(x, y);
      c.scale(Math.min(1, dx / 145), Math.min(1, dx / 145));
      c.fillStyle = paper;
      c.strokeStyle = paper;
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, 62, 0, 2 * Math.PI);
      if (filled) c.fill();
      else {
        if (j !== p.n - 1) c.globalAlpha = 0.5;
        c.stroke();
      }
      const shade = filled ? ink : paper;
      if (j === p.n - 1) {
        c.lineWidth = 6;
        c.strokeStyle = shade;
        c.lineJoin = "round";
        c.stroke(
          new Path2D(
            "M-32 -9H32V6H-32ZM-27 6V33H27V6M0 -9V33M0 -9C-55 -8 -15 -60 0 -9C55 -8 15 -60 0 -9",
          ),
        );
      } else icon(0, 0, 1.32, shade, c);
      c.restore();
    }
    c.textAlign = "center";
    c.fillStyle = paper;
    c.font = "600 43px -apple-system, Arial, sans-serif";
    const left = p.n - p.fill;
    c.fillText(
      !left
        ? "¡Ya puedes canjear tu premio!"
        : left === 1
          ? "Te falta un sello"
          : "Te faltan " + left + " sellos",
      562,
      383,
    );
  }
  all("[data-kind]").forEach(
    (b) => (b.onclick = () => choose(Number(b.dataset.kind))),
  );
  all("[data-ex]").forEach(
    (b) =>
      (b.onclick = () => {
        const example = gallery.children[Number(b.dataset.ex)];
        gallery.scrollLeft =
          example.offsetLeft - gallery.children[0].offsetLeft;
        example.click();
      }),
  );
  all("[data-close]").forEach(
    (b) => (b.onclick = () => b.closest("dialog").close()),
  );
  $("#minus").onclick = () => adjust(-1);
  $("#more").onclick = () => adjust(1);
  $("#stampButton").onclick = stamp;
  return () => {
    abort.abort();
    const panel = root.querySelector(".panel");
    if (panel) root.querySelector("#slot").append(panel);
    for (const node of all(".gallery,.shades,#sector")) node.replaceChildren();
  };
}
