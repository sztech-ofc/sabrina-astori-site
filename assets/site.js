/* Site da Sabrina Astori. Notícias e projetos vêm da API do gabinete (cadastrados no painel);
   o que está no HTML é o conteúdo de reserva, mostrado se a API não responder.
   Endereço da API: <meta name="gabinete-api" content="https://<painel>/api/publico/<slug>"> */
(function () {
  'use strict';
  document.documentElement.classList.add('js');

  var API = (document.querySelector('meta[name="gabinete-api"]') || {}).content || '';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var STATUS = { nova: 'Recebida', em_analise: 'Em análise', encaminhada: 'Encaminhada', resolvida: 'Resolvida', nao_procede: 'Não procede' };
  var whatsapp = null;

  function chamar(caminho, opcoes) {
    return fetch(API + caminho, opcoes).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (dados) {
        if (!res.ok) {
          var e = new Error(dados.erro || 'Não foi possível falar com o gabinete agora.');
          e.campos = dados.campos || {};
          throw e;
        }
        return dados;
      });
    });
  }
  function linkWhats(texto) { return 'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(texto); }
  function milhar(n) { return Number(n || 0).toLocaleString('pt-BR'); }
  function dataHora(iso) {
    return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  }

  // ---------- animações ----------
  var animar = 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  var contar = function () {}; // conta números até o valor (definido abaixo quando há animação)
  var revelarNovo = function (el) { el.classList.add('visivel'); }; // elementos criados depois do carregamento

  // separa o texto em palavras (mantém <em> e outros elementos), cada uma num <span class=classe>
  function separarPalavras(el, classe) {
    var palavras = [];
    (function percorrer(no) {
      Array.prototype.slice.call(no.childNodes).forEach(function (filho) {
        if (filho.nodeType === 3) {
          // pontuação colada num elemento (ex.: <em>de perto</em>.) não pode cair sozinha na linha de baixo
          var anterior = filho.previousSibling;
          var colado = anterior && anterior.nodeType === 1 && /^\S/.test(filho.textContent);
          var frag = document.createDocumentFragment();
          filho.textContent.split(/(\s+)/).forEach(function (parte) {
            if (!parte) return;
            if (/^\s+$/.test(parte)) { frag.appendChild(document.createTextNode(parte)); return; }
            var s = document.createElement('span');
            s.className = classe;
            s.textContent = parte;
            frag.appendChild(s);
            palavras.push(s);
          });
          var primeiro = frag.firstChild;
          no.replaceChild(frag, filho);
          if (colado && primeiro && primeiro.nodeType === 1) {
            var junto = document.createElement('span');
            junto.style.whiteSpace = 'nowrap';
            no.insertBefore(junto, anterior);
            junto.appendChild(anterior);
            junto.appendChild(primeiro);
          }
        } else if (filho.nodeType === 1) {
          percorrer(filho);
        }
      });
    })(el);
    palavras.forEach(function (s, i) { s.style.setProperty('--i', i); });
    return palavras;
  }

  if (animar) {
    document.documentElement.classList.add('anima');

    // títulos entram palavra por palavra
    $$('.secao-cabeca h2, .projetos-cabeca h2, .pedido-cabeca h2, .duvidas-cabeca h2, .pagina-cabeca h1, .fim-chamada h2').forEach(function (h) {
      separarPalavras(h, 'palavra-anim');
      if (!h.closest('[data-revelar]')) h.setAttribute('data-observar', '');
    });
    // listas em cascata
    $$('.compromissos, .lista-projetos, .lista-duvidas, .passos, .fim-dados').forEach(function (lista) {
      lista.setAttribute('data-escalonar', '');
      Array.prototype.forEach.call(lista.children, function (item, i) { item.style.setProperty('--i', i); });
      if (!lista.closest('[data-revelar]')) lista.setAttribute('data-observar', '');
    });

    // aparecer ao rolar; quem entra junto na tela ganha um pequeno atraso em sequência
    var obs = new IntersectionObserver(function (itens) {
      var k = 0;
      itens.filter(function (i) { return i.isIntersecting; })
        .sort(function (a, b) { return a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left; })
        .forEach(function (i) {
          i.target.style.setProperty('--atraso', Math.min(k++, 5) * 0.09 + 's');
          i.target.classList.add('visivel');
          $$('[data-contar]', i.target).concat(i.target.hasAttribute('data-contar') ? [i.target] : []).forEach(contar);
          obs.unobserve(i.target);
        });
    }, { rootMargin: '0px 0px -10% 0px' });

    // contador: 0 → valor, desacelerando
    contar = function (el) {
      var alvo = Number(el.getAttribute('data-contar'));
      if (!alvo || el.dataset.contado) return;
      el.dataset.contado = '1';
      var sufixo = el.getAttribute('data-sufixo') || '';
      var inicio = null;
      var passo = function (t) {
        if (inicio === null) inicio = t;
        var x = Math.min(1, (t - inicio) / 1600);
        el.textContent = Math.round(alvo * (1 - Math.pow(1 - x, 4))).toLocaleString('pt-BR') + sufixo;
        if (x < 1) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    };
    $$('.destaque-valor').forEach(function (el) {
      var m = el.textContent.trim().match(/^(\d[\d.]*)(\D*)$/); // aceita milhar com ponto: 1.781
      if (m) { el.setAttribute('data-contar', m[1].replace(/\./g, '')); el.setAttribute('data-sufixo', m[2]); el.textContent = '0' + m[2]; }
    });
    $$('[data-revelar], [data-observar]').forEach(function (el) { obs.observe(el); });
    revelarNovo = function (el) { obs.observe(el); };

    // efeitos ligados à rolagem: cada elemento recebe --p (0 a 1) conforme passa pela tela
    var manifesto = $('.manifesto-texto');
    var palavrasManifesto = manifesto ? separarPalavras(manifesto, 'palavra-rolagem') : [];
    var limitar = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
    var efeitos = [
      // capa: 0 no topo, 1 quando a capa saiu da tela
      { el: $('.capa'), calc: function (r, vh) { return limitar(-r.top / Math.max(1, r.height)); } },
      // manifesto: as palavras acendem enquanto o bloco atravessa a tela
      { el: $('.manifesto'), calc: function (r, vh) { return limitar((vh * 0.9 - r.top) / (r.height * 0.75 + vh * 0.35)); },
        depois: function (p) {
          var n = palavrasManifesto.length, faixa = 5;
          palavrasManifesto.forEach(function (s, i) {
            s.style.setProperty('--v', limitar((p * (n + faixa) - i) / faixa).toFixed(3));
          });
        } },
      // destaque: cresce enquanto entra
      { el: $('.destaque'), calc: function (r, vh) { return limitar((vh - r.top) / (vh * 0.7)); } },
      // rodapé: nome sobe e painel desliza
      { el: $('.fim-palco'), calc: function (r, vh) { return limitar((vh - r.top) / (vh * 0.65)); } }
    ].filter(function (e) { return e.el; });

    var pendente = false;
    var atualizar = function () {
      pendente = false;
      var vh = window.innerHeight;
      efeitos.forEach(function (e) {
        var r = e.el.getBoundingClientRect();
        if (r.bottom < -vh || r.top > vh * 2) return; // longe da tela: nada a fazer
        var p = e.calc(r, vh);
        if (e.ultimo === p) return;
        e.ultimo = p;
        e.el.style.setProperty('--p', p.toFixed(4));
        if (e.depois) e.depois(p);
      });
    };
    var agendar = function () { if (!pendente) { pendente = true; requestAnimationFrame(atualizar); } };
    window.addEventListener('scroll', agendar, { passive: true });
    window.addEventListener('resize', agendar);
    atualizar();

    // capa: foto e círculo acompanham o mouse em camadas (o nome fica parado) (só com mouse, não no toque)
    var capa = $('.capa.recorte');
    if (capa && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      var alvoMouse = null;
      capa.addEventListener('pointermove', function (ev) {
        var r = capa.getBoundingClientRect();
        var x = ((ev.clientX - r.left) / r.width - 0.5) * 2;
        var y = ((ev.clientY - r.top) / r.height - 0.5) * 2;
        if (alvoMouse) return;
        alvoMouse = requestAnimationFrame(function () {
          alvoMouse = null;
          capa.style.setProperty('--mx', x.toFixed(3));
          capa.style.setProperty('--my', y.toFixed(3));
        });
      });
      capa.addEventListener('pointerleave', function () {
        capa.style.setProperty('--mx', '0');
        capa.style.setProperty('--my', '0');
      });
    }
  } else {
    $$('[data-revelar]').forEach(function (el) { el.classList.add('visivel'); });
  }

  // ---------- menu do celular fecha ao escolher ----------
  $$('.menu-movel a').forEach(function (a) {
    a.addEventListener('click', function () { a.closest('details').open = false; });
  });

  // ---------- máscara de telefone ----------
  $$('input[type="tel"]').forEach(function (el) {
    el.addEventListener('input', function () {
      var d = el.value.replace(/\D/g, '').slice(0, 11);
      el.value = d.length > 10 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7)
        : d.length > 6 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6)
        : d.length > 2 ? '(' + d.slice(0, 2) + ') ' + d.slice(2) : d;
    });
  });

  // ---------- dados do gabinete ----------
  if (API) {
    chamar('').then(function (g) {
      $$('[data-numero]').forEach(function (el) {
        var valor = g.numeros[el.getAttribute('data-numero')] || 0;
        if (!animar || !valor) { el.textContent = milhar(valor); return; }
        el.setAttribute('data-contar', valor);
        // fora de um bloco que ainda vai aparecer: conta já; senão conta quando o bloco aparecer
        var bloco = el.closest('[data-revelar]');
        if (!bloco || bloco.classList.contains('visivel')) contar(el);
      });
      if (g.numeros.resolvidos > 0) $$('[data-se-numeros]').forEach(function (el) { el.hidden = false; });
      $$('select[data-opcoes]').forEach(function (sel) {
        (g[sel.getAttribute('data-opcoes')] || []).forEach(function (o) { sel.add(new Option(o.nome, o.id)); });
      });
      if (g.whatsapp) {
        whatsapp = g.whatsapp;
        $$('[data-whatsapp]').forEach(function (a) { a.href = linkWhats(a.getAttribute('data-whatsapp')); a.hidden = false; });
      }
    }).catch(function () { /* sem API, o site segue com o conteúdo fixo */ });
  }

  // ---------- notícias e projetos (do painel) ----------
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var SITUACAO = { protocolado: 'Protocolado', em_tramitacao: 'Em tramitação', aprovado: 'Aprovado', lei: 'Virou lei', arquivado: 'Arquivado', conquista: 'Conquista' };
  function dataExtenso(iso) {
    var d = new Date(new Date(iso).toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    return d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear();
  }
  function criar(tag, classe, texto) {
    var el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto) el.textContent = texto;
    return el;
  }
  function esvaziar(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  var gradeNoticias = $('[data-publicacoes="noticia"]');
  if (API && gradeNoticias) {
    chamar('/publicacoes?tipo=noticia&limite=' + (gradeNoticias.getAttribute('data-limite') || 3)).then(function (r) {
      if (!r.itens || !r.itens.length) return;
      esvaziar(gradeNoticias);
      r.itens.forEach(function (n) {
        var cartao = criar(n.link ? 'a' : 'article', 'cartao-noticia');
        if (n.link) { cartao.href = n.link; cartao.rel = 'noopener'; cartao.target = '_blank'; }
        cartao.setAttribute('data-revelar', '');
        if (n.imagem_id) {
          var moldura = criar('span', 'cartao-noticia-imagem');
          var img = criar('img');
          img.src = API + '/midia/' + n.imagem_id;
          img.alt = '';
          img.loading = 'lazy';
          img.decoding = 'async';
          img.width = 800;
          img.height = 600;
          moldura.appendChild(img);
          cartao.appendChild(moldura);
        }
        cartao.appendChild(criar('span', 'data', dataExtenso(n.publicado_em)));
        cartao.appendChild(criar('strong', '', n.titulo));
        if (n.resumo) cartao.appendChild(criar('span', 'resumo', n.resumo));
        gradeNoticias.appendChild(cartao);
        revelarNovo(cartao);
      });
    }).catch(function () { /* fica o conteúdo do HTML */ });
  }

  var listaProjetos = $('[data-publicacoes="projeto"]');
  if (API && listaProjetos) {
    chamar('/publicacoes?tipo=projeto&limite=' + (listaProjetos.getAttribute('data-limite') || 8)).then(function (r) {
      if (!r.itens || !r.itens.length) return;
      esvaziar(listaProjetos);
      r.itens.forEach(function (p, i) {
        var li = criar('li');
        li.style.setProperty('--i', i);
        li.appendChild(criar('span', 'projeto-titulo', p.titulo));
        li.appendChild(criar('span', 'projeto-numero', p.numero || String(new Date(p.publicado_em).getFullYear())));
        li.appendChild(criar('span', 'projeto-situacao', SITUACAO[p.situacao] || 'Autoria'));
        listaProjetos.appendChild(li);
      });
    }).catch(function () { /* fica o conteúdo do HTML */ });
  }

  // ---------- pedido ----------
  var form = $('[data-pedido]');
  if (form) {
    var confirmacao = $('[data-confirmacao]');
    var erroGeral = $('[data-erro-geral]', form);
    var limparErros = function () {
      erroGeral.hidden = true;
      $$('[data-erro]', form).forEach(function (el) { el.textContent = ''; });
      $$('.com-erro', form).forEach(function (el) { el.classList.remove('com-erro'); });
    };
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (form.classList.contains('enviando')) return;
      limparErros();
      var f = form.elements;
      var corpo = {
        nome: f.nome.value, telefone: f.telefone.value, email: f.email.value,
        bairro_id: f.bairro_id.value || null, categoria_id: f.categoria_id.value || null,
        assunto: f.assunto.value, mensagem: f.mensagem.value, local: f.local.value,
        consentimento: f.consentimento.checked, website: f.website.value
      };
      form.classList.add('enviando');
      chamar('/pedidos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
        .then(function (r) {
          var final = corpo.telefone.replace(/\D/g, '').slice(-4);
          $('[data-protocolo]').textContent = r.protocolo;
          $('[data-link-acompanhar]').href = 'acompanhar.html?protocolo=' + r.protocolo + '&final=' + final;
          if (whatsapp) {
            $('[data-whatsapp-protocolo]').href = linkWhats('Olá! Enviei a demanda nº ' + r.protocolo + ' pelo site e quero receber as atualizações por aqui.');
            $('[data-dica-whatsapp]').hidden = false;
          }
          form.reset();
          form.hidden = true;
          confirmacao.hidden = false;
          confirmacao.scrollIntoView({ behavior: 'smooth', block: 'center' });
        })
        .catch(function (e) {
          Object.keys(e.campos || {}).forEach(function (campo) {
            var alvo = $('[data-erro="' + campo + '"]', form);
            if (!alvo) return;
            alvo.textContent = e.campos[campo];
            var c = alvo.closest('.campo');
            if (c) c.classList.add('com-erro');
          });
          // foca o primeiro campo com erro na ordem da tela
          var primeiro = null;
          Array.prototype.some.call(form.elements, function (el) {
            if (el.name && e.campos && e.campos[el.name]) { primeiro = el; return true; }
            return false;
          });
          if (primeiro && primeiro.focus) {
            primeiro.focus();
          } else {
            erroGeral.textContent = e.message;
            erroGeral.hidden = false;
          }
        })
        .then(function () { form.classList.remove('enviando'); });
    });
    $('[data-novo-pedido]').addEventListener('click', function () {
      confirmacao.hidden = true;
      form.hidden = false;
      form.elements.nome.focus();
    });
  }

  // ---------- acompanhar ----------
  var consulta = $('[data-consulta]');
  if (consulta) {
    var resultado = $('[data-resultado]');
    var erro = $('[data-erro-consulta]');
    var consultar = function () {
      var p = consulta.elements.protocolo.value.replace(/\D/g, '');
      var fim = consulta.elements.final.value.replace(/\D/g, '');
      erro.hidden = true;
      resultado.hidden = true;
      if (!p || fim.length !== 4) {
        erro.textContent = 'Informe o protocolo e os 4 últimos dígitos do telefone.';
        erro.hidden = false;
        return;
      }
      history.replaceState(null, '', '?protocolo=' + p + '&final=' + fim);
      chamar('/pedidos/' + p + '?final=' + fim).then(function (r) {
        $('[data-r-protocolo]').textContent = r.protocolo;
        var st = $('[data-r-status]');
        st.textContent = STATUS[r.status] || r.status;
        st.className = 'situacao situacao-' + r.status;
        $('[data-r-titulo]').textContent = r.titulo;
        var lista = $('[data-r-eventos]');
        lista.textContent = '';
        r.eventos.forEach(function (e) {
          var li = document.createElement('li');
          var quando = document.createElement('span');
          quando.className = 'quando';
          quando.textContent = dataHora(e.quando);
          var titulo = document.createElement('strong');
          titulo.textContent = e.tipo === 'criacao' ? 'Demanda registrada'
            : e.tipo === 'resposta' ? 'Resposta do gabinete' : (STATUS[e.status] || 'Atualização');
          li.appendChild(quando);
          li.appendChild(titulo);
          if (e.texto) {
            var t = document.createElement('p');
            t.className = 'resposta';
            t.textContent = e.texto;
            li.appendChild(t);
          }
          lista.appendChild(li);
        });
        resultado.hidden = false;
      }).catch(function (e) {
        erro.textContent = e.message;
        erro.hidden = false;
      });
    };
    consulta.addEventListener('submit', function (ev) { ev.preventDefault(); consultar(); });
    var q = new URLSearchParams(location.search);
    if (q.get('protocolo')) {
      consulta.elements.protocolo.value = q.get('protocolo');
      consulta.elements.final.value = q.get('final') || '';
      consultar();
    }
  }
})();
