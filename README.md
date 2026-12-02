<div align="center">

# HORIZONTE

**Um buraco negro calculado em tempo real no seu navegador, raio de luz por raio de luz.**

### [🕳️ Ver ao vivo](https://gabrieldlara22.github.io/horizonte)

![WebGL2](https://img.shields.io/badge/WebGL2-shader%20puro-990000?logo=webgl&logoColor=fff)
![Zero dependências](https://img.shields.io/badge/depend%C3%AAncias-0-ffb35c)
![Física validada](https://img.shields.io/badge/f%C3%ADsica-23%20testes-2ea043?logo=node.js&logoColor=fff)
![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)

<img src="docs/hero.jpg" alt="Buraco negro com disco de acreção e lente gravitacional" width="920" />

</div>

---

Nada aqui é imagem ou vídeo. A cada quadro, **um raio de luz é disparado por pixel** (cerca de um milhão por quadro) e sua trajetória é integrada através do espaço-tempo curvo de Schwarzschild, direto na placa de vídeo. A lente gravitacional, o disco "dobrado", o anel de fótons e o efeito Doppler surgem da própria física, sem truques visuais.

## ✨ O que dá para ver

<img src="docs/comparacao.jpg" alt="Sem gravidade vs. com relatividade geral" width="920" />
<p align="center"><sub><b>Esquerda:</b> como seria se a luz andasse em linha reta. <b>Direita:</b> com relatividade geral. É o <b>mesmo disco plano</b>: a gravidade curva a luz da parte de trás por cima e por baixo do buraco negro.</sub></p>

| Fenômeno | O que acontece |
|---|---|
| ⚫ **Sombra** | Região de onde nenhuma luz escapa. É cerca de 2,6× maior que o horizonte de eventos, porque a luz com parâmetro de impacto abaixo de 3√3/2 rs também é capturada |
| 🌀 **Lente gravitacional** | O disco atrás do buraco aparece por cima e por baixo da sombra, e as estrelas do fundo se deformam |
| 💍 **Anel de fótons** | Uma linha fina de luz que deu voltas ao redor do buraco na esfera de fótons (1,5 rs) |
| 🚀 **Doppler relativístico** | O gás orbita a até 50% da velocidade da luz: um lado fica azulado e brilhante, o outro avermelhado e apagado |
| 🔴 **Desvio gravitacional para o vermelho** | A luz perde energia ao "subir" do poço gravitacional |
| 🌪️ **Rotação kepleriana** | As partes internas do disco giram mais rápido (ω ∝ r⁻³ᐟ²), criando o cisalhamento turbulento |

<img src="docs/cenas.jpg" alt="Cenas: realista com Doppler, vista de cima, na borda, rasante" width="920" />
<p align="center"><sub>Realista com Doppler · vista de cima · a 6 rs do centro · rasante ao disco</sub></p>

## 🔬 A física

Em unidades onde o raio de Schwarzschild vale 1, cada raio de luz é integrado com

$$\frac{d^2\vec{x}}{d\lambda^2} = -\frac{3}{2}\,h^2\,\frac{\vec{x}}{r^5}, \qquad h = |\vec{x}\times\vec{v}| \text{ (constante)}$$

que reproduz exatamente a equação da órbita da luz na métrica de Schwarzschild, $u'' + u = \tfrac{3}{2}u^2$ (com $u = 1/r$).

- **Integrador:** Verlet com velocidade e **passo adaptativo** (pequeno perto do horizonte, grande longe)
- **Disco de acreção:** modelo de disco fino de **Shakura–Sunyaev**, $T(r) \propto r^{-3/4}(1-\sqrt{r_{in}/r})^{1/4}$, com borda interna na **ISCO** (3 rs)
- **Cor:** radiação de **corpo negro** para cada temperatura
- **Doppler:** $D = 1/[\gamma(1-\beta\cos\theta)]$ com $\beta = \sqrt{r_s/2(r-r_s)}$, mais o fator gravitacional $\sqrt{1-r_s/r}$. O brilho escala com $D^{3,5}$
- **Céu:** estrelas e nebulosa procedurais, deformadas pela mesma lente

### ✅ Validado com testes

O integrador que roda no shader é o mesmo de [`src/physics.js`](src/physics.js), testado contra resultados conhecidos:

| Teste | Resultado |
|---|---|
| Deflexão da luz vs. previsão analítica de campo fraco | erro **< 1%** |
| Luz das estrelas desviada pelo Sol ([Eddington, 1919](https://pt.wikipedia.org/wiki/Experimento_de_Eddington)) | **1,75″** ✔ |
| Captura no parâmetro de impacto crítico 3√3/2 ≈ 2,598 rs | ✔ |
| Raios no limite passam pela esfera de fótons (1,5 rs) | ✔ |
| Velocidade orbital na ISCO = c/2 | ✔ |
| Doppler longitudinal e transversal | ✔ |
| Raio de Schwarzschild do Sol (2,95 km) e da Terra (8,9 mm) | ✔ |

## 🎮 Controles

<img src="docs/interface.jpg" alt="Interface com painel de controle" width="920" />

| Ação | Como |
|---|---|
| Girar | arrastar (ou um dedo) |
| Zoom | roda do mouse (ou pinça) |
| Esconder interface | <kbd>H</kbd> |
| Modo cinema (voo automático) | <kbd>C</kbd> |
| Foto em PNG | <kbd>P</kbd> |
| Ligar/desligar a gravidade | <kbd>G</kbd> |
| Pausar o tempo | <kbd>Espaço</kbd> |

O painel ainda tem 6 cenas prontas, controles de Doppler, temperatura e tamanho do disco, bloom, exposição e um painel **"O que estou vendo?"**, que explica cada fenômeno e calcula o tamanho do horizonte para a massa da Terra, do Sol, de Sagitário A\* e de M87\*.

## 🏗️ Arquitetura

```mermaid
flowchart LR
    A["main.js<br/><sub>UI, câmera, loop</sub>"] --> B["renderer.js<br/><sub>WebGL2</sub>"]
    B --> C["blackhole.js<br/><sub>shader: 1 raio por pixel</sub>"]
    C -- "HDR (RGBA16F)" --> D["bloom<br/><sub>3 níveis, gaussiano separável</sub>"]
    D --> E["composição<br/><sub>ACES, vinheta, grão</sub>"]
    F["physics.js<br/><sub>mesmo integrador, em JS</sub>"] -. "validado por testes" .-> C
```

```
src/
├── shaders/blackhole.js   # traçado de raios relativístico (GLSL)
├── shaders/post.js        # bloom, tone mapping ACES, vinheta, grão de filme
├── renderer.js            # programas, framebuffers HDR, pipeline de pós-processamento
├── physics.js             # física de Schwarzschild + integrador de referência
├── camera.js              # câmera orbital com amortecimento
├── settings.js            # padrões e cenas prontas
└── main.js                # interface, interação, qualidade adaptativa
```

**Detalhes técnicos**

- **Qualidade adaptativa:** a resolução interna se ajusta sozinha para manter a fluidez em qualquer máquina
- **Renderização HDR** em ponto flutuante de 16 bits, com fallback automático para 8 bits
- **Bloom em cascata** (½, ¼ e ⅛ da resolução) com desfoque gaussiano de 9 amostras usando filtragem linear (5 leituras por passo)
- **Câmera com amortecimento exponencial** independente do FPS, com suporte a toque e pinça

## 🚀 Rodando localmente

Só precisa do [Node.js](https://nodejs.org) 18+ e de um navegador com WebGL2.

```bash
npm start    # http://localhost:5173
npm test     # 23 testes de física e câmera
```

> Funciona melhor com placa de vídeo dedicada, mas roda até em notebooks e celulares, porque a qualidade se ajusta sozinha.

## 📚 Referências

- Luminet, J.-P. (1979). *Image of a spherical black hole with thin accretion disk*. A&A 75, 228
- Shakura, N. I. & Sunyaev, R. A. (1973). *Black holes in binary systems*. A&A 24, 337
- James, O. et al. (2015). *Gravitational lensing by spinning black holes in astrophysics, and in the movie Interstellar*. CQG 32
- Event Horizon Telescope Collaboration (2019). *First M87 Event Horizon Telescope Results*

## 📄 Licença

[MIT](LICENSE)
