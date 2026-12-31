# Compasso · estudos de piano

Aplicação web para organizar repertório, partituras anotadas, trechos difíceis, ciclos de prática com metrônomo e orientações das aulas. Interface em português, responsiva para computador e iPad de 12,9 polegadas. Versão 0.3, em teste. **Vai só testar? Leia [Como testar](COMO-TESTAR.md).**

Os ciclos guiam a prática ao piano. O Compasso também reproduz gravações importadas e áudios de aulas. As partituras importadas não têm som nem conferência de notas; os exercícios de **Leitura** e de **Harmonia** têm os dois.

## Abrir pelo atalho no Windows

Dê dois cliques em **Compasso** na Área de Trabalho. O atalho inicia o serviço em `127.0.0.1:4188` e abre uma janela do navegador padrão (modo aplicativo no Edge ou Chrome quando disponível). O serviço iniciado pelo atalho se encerra após cerca de dois minutos sem receber chamadas. Uma janela ativa faz uma chamada a cada 30 segundos. Se o computador suspender e algum recurso online parar, reabra o atalho.

O acervo depende do endereço e do perfil do navegador. Se estiver vazio, abra o endereço anterior no perfil que usava e exporte o backup em **Preferências e dados**. Antes de restaurar, confira o destino e guarde também uma cópia de qualquer acervo que já exista nele.

Para recriar o atalho após mover a pasta, remova o atalho antigo e execute na raiz do projeto, com Node.js 24 e dependências instaladas:

```powershell
npm run build
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\atalho.ps1
```

Depois de mudanças no código, execute `npm run build` e reabra a janela.

## Ferramentas de estudo

- **Metrônomo flutuante** — toque em ▶ no canto inferior direito. Arraste pelo BPM para mover. Toque no número para ajustar o andamento, os pulsos por compasso e o volume. O modo **Voz** fala “1 e e, 2 e e, 3 e e, 4 e e” em português, com três partes iguais por tempo. Escolha de uma a quatro partes ou mude para **Cliques**. A contagem funciona offline após o carregamento completo. Em **Bater tempo**, toque pelo menos duas vezes no ritmo desejado. O pulso acompanha a navegação e a partitura em tela cheia. Durante uma gravação de vídeo, ele fica acima do painel da câmera. Para ao ocultar a janela ou começar uma rotina ou prática com metrônomo próprio. Em **Só cronômetro** ele continua disponível.
- **Repetição A–B** — nos áudios de Aulas e em Evolução → Minhas gravações, marque A no começo e B no fim da passagem, com pelo menos meio segundo de intervalo. Se estiver pausado, dê play. Ajuste a velocidade, desligue **Repetir A–B** para ouvir o restante ou use **Limpar** para desfazer as marcas. As marcas são temporárias.
- **Retomar peça** — depois de salvar uma prática de peça inteira, use o cartão em Hoje para voltar à última peça e à versão da partitura escolhida no repertório.

## Executar no computador

Requisito: Node.js 24 LTS e npm. No terminal, na pasta do projeto:

```powershell
git clone https://github.com/hercullestxrsilva/Compasso.git
cd Compasso
npm ci
npm run build
npm start
```

Abra **http://127.0.0.1:4188/**. O servidor precisa ficar aberto para o primeiro acesso. Não é necessário configurar serviços externos para usar partituras, metrônomo, notas, histórico e backups locais.

O navegador armazena seus dados por endereço. `localhost`, `127.0.0.1`, portas diferentes e o futuro domínio HTTPS são acervos separados. Para mudar de endereço ou dispositivo, exporte um backup em **Preferências e dados** e restaure no destino. A restauração substitui o acervo daquele navegador.

Para desenvolvimento com atualização automática:

```powershell
npm run dev
```

Abra http://127.0.0.1:5188/. Para a API opcional, rode `npm run server` em um segundo terminal; o Vite encaminha `/api` para a porta 8787. O modo offline é ativado somente no build de produção.

## Primeiro estudo

1. Em **Repertório**, adicione uma peça e escolha “Quero estudar”, “Em estudo” ou “Já estudei”.
2. Abra a peça e importe um PDF, uma foto ou um print (qualquer imagem; no iPad, também direto da câmera). Vários prints escolhidos juntos viram as páginas de uma só partitura, e no formulário da peça dá para colar um print com Ctrl+V. Versões novas preservam as anteriores.
3. Use caneta, marca-texto ou texto; ao inserir texto, escolha o tamanho da fonte entre 10 e 100. As camadas separam suas notas, dedilhado e orientações do professor. Para reposicionar uma marcação, escolha **Selecionar e mover** e arraste o texto, traço de caneta ou marca-texto. Com um texto selecionado, use **Editar texto e tamanho** para alterá-lo.
   A navegação entre páginas aparece acima e abaixo da partitura. Use **Tela cheia** na barra superior para ampliar a leitura; o botão muda para **Sair da tela cheia**. No computador, Esc também fecha a visualização ampliada.
4. Em **Marcar trecho**, arraste um retângulo sobre a passagem. Registre compassos, objetivo, mão, BPM e revisão.
5. Abra **Praticar**, selecione o trecho e configure duração, repetições, preparação, pausas e progressão do andamento. Em **Duração por → Contínuo (sem fim)**, o metrônomo segue sem contar compassos, repetições ou pausas até você encerrar.
6. Ao terminar, registre como foi. Em **Evolução**, consulte sessões e trechos a revisar.
7. Em **Aulas** (ou em Hoje › **Registrar aula e atividades**), registre a aula com as **anotações do professor**: fotos, prints (Ctrl+V) ou PDF. Ao lado delas, escreva as **atividades da semana**: o que fazer, como praticar, para qual peça, trecho ou exercício do Aquecimento, e até quando (a próxima aula, por padrão). As atividades aparecem em Hoje com **Praticar**. Abaixo ficam o áudio da aula, as anotações com tempo e a transcrição.
8. Exporte seu backup regularmente em **Preferências e dados**.

Em **Evolução → Minhas gravações**, acompanhe o nível do microfone durante uma nova tentativa. Se o indicador não reagir, selecione outra entrada antes de gravar novamente. Para uma gravação antiga cuja barra de reprodução não mostra a duração, use **Criar cópia reproduzível**: o aplicativo tenta gerar um WAV com duração definida, mantendo o arquivo original e oferecendo **Baixar arquivo**. Se o áudio original não contiver sinal ou não puder ser decodificado, uma cópia não consegue recuperar o som ausente.

Rotinas permitem organizar passos com trechos e minutos, inclusive A–B–A; os passos avançam sozinhos, com uma contagem curta entre eles. A camada “Professor” é uma classificação feita por você; ainda não existe uma conta colaborativa de professor.

## Achar os compassos difíceis de uma peça

Em **Praticar → Tocar uma peça inteira**, escolha a peça e toque do começo ao fim no piano MIDI.

1. **Toque no seu andamento.** Em **Livre**, o app acompanha sem interromper: você pode errar, parar, voltar alguns compassos e seguir. Ele termina sozinho no último compasso, ou quando você tocar em **Terminei** (aí vale só o que foi tocado). Com ou sem as repetições da partitura, tanto faz: a volta no `:|` não é parada, e a casa 1 que você pular fica sem nota. O que tocar duas vezes precisa sair nas duas. **Nota por nota** espera cada acerto, e **Com metrônomo** confere também o pulso.
2. **Veja o mapa.** Cada compasso recebe uma nota de 0 a 100, que desce com notas erradas ou deixadas, paradas e queda de andamento. Abaixo de 85, o compasso entra em um trecho. São até quatro trechos de até quatro compassos, do mais difícil ao mais fácil, com o motivo de cada um; na partitura, eles ficam sombreados.
3. **Pratique um trecho por vez.** **Praticar compassos 5 e 6** deixa só esses compassos na tela. O trecho fica pronto com três vezes seguidas de 90% ou mais, com as duas mãos, e o botão leva ao seguinte. Com metrônomo, o andamento começa em 70% do que você usou na peça inteira.
4. **Toque a peça inteira de novo.** O app compara cada trecho com a vez anterior e refaz a lista.

Os trechos entram na peça como os que você marca à mão: aparecem em Repertório, nas rotinas e em Evolução, e o tempo conta para a peça. **Usar só o metrônomo** volta à tela de prática de sempre.

**Sem MIDI** (piano acústico ou iPad), escolha **Eu mesmo avalio**: no fim, marque os compassos em que travou, e o app monta os trechos.

**De onde vêm as notas.** O app não lê notas de um PDF ou de uma foto. O _Pequeno prelúdio em dó maior, BWV 939_, de Bach, e os estudos do Czerny-Germer vêm com o Compasso; também servem as peças dos livros que você adicionou em Leitura ou em Aquecimento. **Abrir arquivo da peça** recebe o `.json` de uma peça já transcrita, no mesmo formato de [Peças de um livro](#peças-de-um-livro), e ela vai direto para a mesa. Se a peça já está no repertório, mesmo com o nome do arquivo ("7) Valsa-da-Chuva"), ela recebe as notas e mantém a partitura. As notas do prelúdio vêm da [edição do Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1593) (Hajo Dezelski, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)), feita a partir da Bach-Gesellschaft de 1890; ornamentos e detalhes podem ser diferentes na sua edição. O mordente é aceito, mas não exigido.

## Desafios de estudo

Em **Evolução → Desafios** (também acessível por **Hoje → Abrir desafios**), crie metas de dias de estudo ou minutos por período. O padrão é estudar em 5 de 7 dias, com 10 minutos por dia. Sessões do Compasso contam automaticamente; estudos fora do app podem ser registrados no desafio. Acompanhe calendário, marcos e diário, arquive os desafios e leve os dados pessoais no backup ZIP.

O fluxo de competição por convite está implementado para cada participante entrar pelo próprio aparelho. A ativação requer Supabase e um endereço HTTPS compartilhado; esta instalação ainda não tem essa conexão configurada. A publicação de sessões compartilha somente data e tempo, mediante clique. Consulte a [avaliação do GymRats, regras e guia de ativação](./MODELO_DESAFIOS.md).

## Relógio de estudo

Na barra lateral (no celular, no cabeçalho), **Iniciar estudo** liga um relógio que vale para o app inteiro: ele continua contando entre as telas, pode ser pausado e sobrevive a recarregar a página. Em **Encerrar**, registre o tempo, a peça estudada (a peça aberta é sugerida) e uma anotação; a sessão aparece em Evolução e soma no tempo de Hoje. O tempo que o Praticar já registrou durante o relógio é descontado, para não contar duas vezes.

## Aquecimento

### Escalas conferidas nota a nota

A primeira aba do **Aquecimento** traz 57 escalas escritas pelo próprio app, sem precisar de arquivo: 12 maiores e 15 menores nas formas natural, harmônica e melódica, com o dedilhado usual. Escolha a forma e a tonalidade, e toque: funciona como a Leitura, com o piano MIDI, com o teclado na tela ou por sua própria avaliação.

- **Mãos**, juntas ou uma de cada vez; **Extensão** de uma ou duas oitavas; **Distância entre as mãos** de uma ou duas oitavas.
- **Variação**: em oitavas; em terças (a esquerda na tônica, a direita uma terça e uma oitava acima); em sextas (a direita na tônica, a esquerda uma sexta abaixo); terças duplas (duas notas em cada mão); movimento contrário (as mãos saem da mesma tecla, abrem e voltam). Na menor melódica em movimento contrário, cada mão segue o próprio sentido: sobe com o 6º e o 7º graus elevados e desce natural.
- O dedilhado aparece nas pontas e nas passagens do polegar. **Dedo em todas as notas** mostra os outros. As terças duplas vêm sem dedilhado.
- **Com metrônomo**, o andamento começa em ♩ = 60 e, depois, no último que você usou naquela escala. Embaixo dos botões fica o mais rápido em que as duas mãos chegaram a 90%.
- Cada botão mostra a armadura, o melhor resultado e um ponto nas tocadas nos últimos dois dias. Cada extensão e cada variação têm resultados separados. **Sortear** prefere as tocadas há mais tempo.
- O app avisa quando a nota está certa em outra oitava e quando os erros se juntam nas passagens do polegar.
- Com o piano MIDI, o resultado traz o **andamento** em que você tocou e a **regularidade** entre as notas; veja [Andamento e regularidade](#andamento-e-regularidade).

### Escalas e estudos em PDF

Importe também PDFs de escalas ou de estudos (Czerny, Hanon…). Cada arquivo vira uma coleção, e cada escala ou estudo, um exercício com o mesmo metrônomo, histórico, revisão e gráfico de andamento dos trechos.

- **Livros de escalas conhecidos** são divididos automaticamente: as escalas maiores em duas oitavas da Piano Street (12 tonalidades) e as escalas menores em duas oitavas da eNovativePiano (15 tonalidades × natural, harmônica e melódica). O arquivo é reconhecido pela impressão digital ou pelo título, número e tamanho das páginas.
- **PDFs com o nome de cada escala no texto** (“C Major”, “Ré menor melódica”…) também são divididos sozinhos.
- **Outros arquivos**: escolha um exercício por página ou marque cada exercício na partitura em **Organizar exercícios**, com a ferramenta **Trecho**. Nomes e ordem podem ser ajustados na lista.

Para escalas, escolha a forma (maior, natural, harmônica, melódica) e a tonalidade, organizadas pelo ciclo de quintas; **Sortear** prefere as praticadas há mais tempo. **Praticar** abre o exercício em Praticar, com quatro compassos e o clique de colcheias; **Conferir no piano** abre a mesma escala na aba Escalas. Em **Hoje**, o plano começa com um aquecimento curto (5 min): uma revisão vencida ou, senão, o próximo exercício do rodízio, que conta também o que você tocou na aba Escalas. Os PDFs ficam só no seu dispositivo (e nos seus backups); eles não fazem parte do projeto.

### Livros de técnica conferidos nota a nota

O **Czerny-Germer** vem com o Compasso, em duas abas ao lado das Escalas: parte I, com 50 estudos fáceis, e parte II, com 32 de nível médio. A seleção e o dedilhado são de Heinrich Germer (1837–1913); tudo está em domínio público. Se você já tinha adicionado o livro por um arquivo, continua valendo a sua cópia, com os seus resultados.

**Adicionar livro** recebe outro livro de estudos já transcrito (o mesmo `.json` descrito em [Peças de um livro](#peças-de-um-livro), com `"use": "warmup"`). Ele vira uma aba do Aquecimento, com um botão por estudo: o melhor resultado, um ponto nos tocados nos últimos dois dias e, embaixo, o andamento mais rápido em que as duas mãos chegaram a 90%.

- Funciona como a Leitura: **No meu tempo** ou **Com metrônomo**, conferindo com o piano MIDI, com o teclado na tela ou por você mesmo. Escolha uma mão ou as duas e de 20% a 100% do andamento do livro.
- Em andamentos lentos, o metrônomo conta a figura menor: um estudo em mínimas a 43 BPM é contado em semínimas a 86.
- **Repetir** recomeça o mesmo estudo. Apojaturas e trinados podem ser tocados ou não; não contam como erro.
- O tempo entra em Evolução e nas metas como “Aquecimento · nome do livro”, separado da Leitura.

## Importar uma pasta de partituras

Em **Repertório → Importar pasta**, escolha uma pasta do computador. O Compasso lista os PDFs dela e das subpastas; desmarque o que não quiser, corrija nome e compositor se precisar e importe. Cada PDF vira uma peça.

- **Google Drive:** instale o Google Drive para computador e deixe-o aberto. Ele aparece como uma unidade (por exemplo, `G:`); escolha uma pasta dentro de **Meu Drive**. Na primeira vez, a busca pode demorar. OneDrive e outras nuvens com pasta no computador funcionam do mesmo jeito.
- **Nome e compositor** vêm do nome do arquivo: `Chopin - Noturno op. 9.pdf` ou `Noturno op. 9 - Chopin.pdf`. Sem um compositor reconhecido no nome, vale o nome da subpasta; se também não houver, o campo fica vazio.
- **Buscar novas** aparece depois da primeira importação e marca só o que chegou desde então. Arquivos já importados não se repetem, mesmo renomeados. Os que você deixou de fora continuam na lista, desmarcados.
- As partituras são copiadas para o app e abrem sem internet. Mudar ou apagar um arquivo na pasta não altera a cópia nem as anotações, e o Compasso nunca altera a pasta.

A escolha de pasta funciona no Chrome e no Edge do computador. No iPad, no Safari e no Firefox, o botão vira **Importar PDFs** e permite escolher vários arquivos de uma vez.

## Leitura à primeira vista

Em **Leitura**, o app escreve uma partitura nova a cada exercício. São dez níveis, de uma mão em cinco dedos até as duas mãos com síncopes, acidentes, notas duplas e todos os tons do app. Em **Personalizar exercício**, escolha mãos, tonalidade, compasso, tamanho e andamento.

- **No meu tempo**: a partitura espera você acertar cada nota. **Dica** mostra a nota atual, que passa a contar como corrigida.
- **Com metrônomo**: contagem de entrada e pulso que não espera. Cada nota sai certa, adiantada, atrasada ou não tocada. **Ler à frente** apaga as notas quando o tempo chega nelas.
- **Conferir com**: **Piano MIDI** (cabo USB ou Bluetooth), **Teclado na tela** ou **Eu mesmo avalio**, para piano acústico. No fim, **Ouvir** toca o exercício.

O piano MIDI funciona no Chrome, Edge e Firefox do computador e no Chrome do Android. O navegador pede permissão uma vez. O endereço precisa ser `http://127.0.0.1`, `http://localhost` ou `https`. O Safari e o iPad não oferecem acesso a MIDI; neles, use as outras duas opções.

A precisão considera só a primeira vez em cada exercício. Depois de três leituras, o app pode sugerir subir ou descer um nível. O tempo entra em Evolução, nas metas e nos desafios como uma sessão por período de leitura, e os resultados vão no backup.

### Andamento e regularidade

Com o piano MIDI, nas escalas, nos livros e nos exercícios de leitura, o resultado diz em que andamento você tocou, mesmo sem metrônomo, e quanto o tempo entre as notas variou, em média: até 5% é muito regular; até 10%, regular; até 18%, um pouco irregular; acima disso, irregular. São limites do app, não de um exame.

- Uma frase aponta o que mais se destacou: uma parada e onde ela foi, a passagem do polegar de uma das mãos mais lenta que o resto, o andamento que subiu ou caiu, ou o compasso menos regular.
- O tempo gasto procurando uma nota errada não entra na conta: ela já aparece como corrigida.
- **Andamentos guardados** mostra as últimas vezes em cada escala ou peça de livro. A comparação é sempre com a última vez do mesmo jeito: as mesmas mãos, com ou sem metrônomo.
- São precisas pelo menos oito notas certas depois da primeira. O teclado na tela não mede o andamento.

### Peças de um livro

Em **De um livro**, a Leitura usa peças prontas em vez de gerar uma partitura. **Adicionar livro** recebe um arquivo `.json` no formato do Compasso; escolha a peça na lista ou avance com as setas. O app lembra a peça, mostra quantas você já leu e guarda o melhor resultado de cada uma. Em **Personalizar exercício**, estude uma mão só ou toque a uma parte do andamento do livro (de 20% a 100%). As repetições aparecem na partitura, mas a leitura vai direto do começo ao fim.

O app não lê notas de um PDF ou de uma foto: alguém precisa transcrever o livro antes. O livro fica só no aparelho e no backup. Livros com direitos autorais são para uso pessoal; a pasta `livros/` do projeto está fora do Git por isso.

O arquivo tem este formato, com uma linha de texto por mão:

```json
{
  "format": "compasso-leitura",
  "version": 1,
  "title": "Meu caderno",
  "pieces": [
    {
      "number": "1",
      "title": "Subida",
      "meter": "4/4",
      "signature": ["f#"],
      "tempo": { "text": "Andante", "figure": "q", "bpm": 96 },
      "right": "{p} (d4/1 e4 f4h) | g4h. r | [d4,a4]w",
      "left": "d3w/5 | R | d3w"
    }
  ]
}
```

- **Nota:** letra, sinal impresso (`#`, `b`, `n`, `##` ou `bb`) e oitava; `c4` é o Dó central. Acorde: `[c4,e4]`. Como no papel, o sinal vale até o fim do compasso e a armadura vale para o resto.
- **Duração:** `w` semibreve, `h` mínima, `q` semínima (ou nada), `e` colcheia, `s` semicolcheia, `t` fusa; `.` pontua e `..` pontua duas vezes; `3`, `5`, `6` e `7` depois da figura formam quiálteras: `e3` é uma colcheia de tercina e `t5`, uma de cinco fusas no tempo de quatro. `r` é pausa, `R`, o compasso inteiro em pausa, e `x`, um silêncio que não aparece na partitura.
- **Depois da duração, nesta ordem:** marcas (`>` acento, `^` marcato, `'` staccato, `v` staccatissimo, `_` tenuto, `!` fermata, `*` trinado, `m` mordente), `~` ligadura de valor, `/1` dedo. `[c4~,e4]` liga só uma nota do acorde. `(` e `)` abrem e fecham a ligadura de frase; `{mf}` é dinâmica (`{più_f}`: o `_` vira espaço).
- **Compassos:** `|`, `|:` e `:|`. Casas de 1ª e 2ª vez: `|1` antes da primeira e `:|2` entre as duas; na Leitura e com metrônomo não há repetição, e toca-se uma depois da outra. `:| |:` no meio de um compasso o divide em duas partes, que juntas têm a duração dele. `3/4` no começo de um compasso muda a fórmula; `key=f#,c#` muda a armadura e `key=` a cancela, sempre nas duas mãos.
- **Claves:** `"leftClef": "treble"` começa a mão esquerda em clave de Sol (`"rightClef": "bass"`, a direita em clave de Fá). `@g` e `@f` mudam a clave no meio da peça.
- **Linha de oitava:** `@8` começa o 8va e `@0` termina, com as notas escritas como no papel. **Apojatura:** `&c5 d5q`, ou `&c5,d5 e5q` para duas notas pequenas.
- **Cifras**, em `"chords"`, ao lado de `"right"` e `"left"`: `"C | Dm7 G7 | C . Am7"`. As de um compasso ficam à mesma distância; `.` ocupa um lugar sem cifra.
- **Duas vozes na mesma pauta:** `g4w // c4h e4h`, a de cima primeiro, só nos compassos que precisam.

**Andamento sem número:** quando o livro só diz "Allegro", deixe `tempo` de fora, ou escreva só a figura a contar: `"tempo": { "figure": "q." }`. No app, você escolhe os BPM, e cada peça volta no último andamento que você usou nela.

`"use": "warmup"`, ao lado do título, põe o livro em Aquecimento em vez de Leitura.

`"bars": [5, 8]` abre só esses compassos da peça, com a armadura e as claves que valem ali.

Um erro no texto é recusado com a peça, a mão e o compasso onde está.

## Harmonia e jazz

Em **Harmonia**, cinco trilhas levam das primeiras notas à improvisação. Cada uma tem os seus níveis:

- **Fundamentos:** intervalos; escalas e modos; tríades e inversões.
- **Círculo das quintas:** as doze tonalidades, armaduras e relativos; depois, o que o círculo explica sobre acordes, tons vizinhos e cadeias de dominantes.
- **Harmonia:** campo harmônico; acordes com sétima; funções e progressões; que acorde tocar em uma melodia; acompanhamentos; cadências, empréstimos e modulação.
- **De ouvido:** sentir o tom; baixo e acordes; repetir, harmonizar e transpor melodias.
- **Jazz:** II–V–I; blues e ritmo; formas sem a tônica e tom menor; dominantes secundários, SubV7 e bossa nova; extensões e alterações; drop 2, quartas e tríades superiores; improvisação.

Cada nível tem uma explicação curta, um quadro para ver as teclas e ouvir, e os exercícios:

- **Partituras com cifras**, conferidas nota a nota como na Leitura. Antes de tocar, use **Ouvir** e **Nomes das notas**.
- **Perguntas rápidas**, em rodadas de oito ou nove: tocar o acorde da cifra, tocar o que ouviu, reconhecer de ouvido ou escolher a resposta. Com o piano MIDI ou o teclado na tela, vale qualquer oitava. Com piano acústico, veja a resposta e diga se acertou.
- **No círculo:** ache cada tom no círculo das quintas, com ou sem os nomes. No alto da trilha, toque em um tom para ouvir e ver armadura, relativo, vizinhos e quantos exercícios você já fez nele.

O **Tom**, no alto da página, muda tudo: textos, quadro, partituras e perguntas, nos doze tons maiores (o menor é sempre o relativo). Um exercício conta como feito com 90% ou mais, em cada tom separadamente. **Para rever hoje** traz de volta o que você já estudou, com intervalos cada vez maiores: 1, 3, 7, 14, 30 e 60 dias. O tempo entra em Evolução e nas metas como “Harmonia e jazz”, e os resultados vão no backup.

As colcheias são conferidas iguais, sem o balanço do suingue. Textos, perguntas e partituras foram escritos para o app; as melodias são de domínio público. No fim da página há livros, PDFs e sites para ir além, com a licença dos que foram conferidos. O registro das fontes e as próximas fases estão em [PLANO_HARMONIA.md](PLANO_HARMONIA.md).

## Uso offline e iPad

O build inclui manifesto, ícones, fontes locais e service worker. Abra online e aguarde a indicação **“Aplicativo preparado para abrir offline neste navegador”** em Preferências. Partituras importadas, anotações e histórico ficam em IndexedDB; o cache guarda os arquivos do aplicativo. IA e nuvem exigem conexão.

Para usar no iPad, disponibilize o servidor em um domínio **HTTPS com certificado válido**, abra no Safari e use **Compartilhar → Adicionar à Tela de Início**. O endereço `127.0.0.1` do computador não funciona como endereço do computador no iPad. O projeto ainda não foi publicado em um domínio.

O layout foi inspecionado em tamanhos de tela de tablet; Apple Pencil, áudio, gravação, instalação e interrupções ainda precisam de teste no iPad físico. Mantenha a tela ativa durante a prática. O aplicativo pausa o metrônomo ao perder visibilidade; o sistema pode suspender áudio e microfone em segundo plano.

Dados locais não são sincronizados automaticamente. A persistência solicitada ao navegador reduz o risco de descarte, mas não substitui backup.

## Backup

**Preferências e dados → Exportar backup** gera um `.zip` com `manifest.json` (peças, trechos, marcações, sessões, aulas, notas, tarefas e rotinas) e a pasta `assets/` com as partituras e os áudios originais, sem conversão. No Chrome e no Edge do computador você escolhe onde salvar, e o backup só é registrado depois que o arquivo foi gravado. Nos outros navegadores o arquivo vai para Downloads; como o navegador não confirma o salvamento, a tela mostra “Última exportação”. O limite é de 4 GB por backup (ZIP sem zip64), e o navegador precisa de espaço livre parecido com o tamanho do acervo; a tela avisa quando ele parece insuficiente. O arquivo é montado em partes, mas o Safari pode mantê-lo inteiro na memória: no iPad, acervos acima de ~1 GB ainda precisam de teste no aparelho. Se o navegador não conseguir ler algum arquivo, você pode exportar o restante sem ele. Gravações interrompidas que ainda não foram recuperadas não entram no backup.

A restauração aceita o `.zip` (inclusive extraído e compactado de novo em uma pasta) e os `.json` de versões anteriores (até 180 MB). Antes de mexer em qualquer dado, ela confere o índice, a presença, o tamanho e a soma de verificação de cada arquivo e as ligações entre registros. Depois mostra um resumo para você confirmar, com a opção de exportar antes o acervo atual. Tudo é gravado em uma única transação: se algo falhar, inclusive por falta de espaço, nada muda. A tela mostra quando foi o último backup deste navegador e avisa quando passa de 7 dias ou há arquivos novos desde então.

## Ativar IA opcional

Copie `.env.example` para `.env` e preencha **somente no servidor** `OPENAI_API_KEY`. Nunca coloque essa chave em variáveis `VITE_*`. Os modelos padrão são configuráveis:

```dotenv
OPENAI_TRANSCRIPTION_MODEL=whisper-1
OPENAI_SUMMARY_MODEL=gpt-4.1-mini
```

Para uso apenas no próprio computador, `ALLOW_LOCAL_AI=true` permite chamadas de loopback com host e origem locais. Reinicie o servidor após editar `.env`. Em hospedagem use `ALLOW_LOCAL_AI=false` e configure autenticação Supabase. A utilização do provedor pode gerar custos na conta associada à chave.

Áudio é enviado ao provedor somente ao clicar em **Transcrever áudio**, e a transcrição somente ao clicar em **Analisar transcrição**. As propostas de tarefa precisam ser aceitas individualmente. Cada proposta contém evidência literal da transcrição; o servidor descarta propostas sem evidência correspondente. Isso não garante que toda interpretação esteja correta: revise o texto.

Limites iniciais: áudio de até 24 MB por transcrição, texto até 100.000 caracteres e duas chamadas simultâneas de IA por processo. Gravações longas exigem recorte externo ou transcrição manual nesta versão. Nenhuma chave ou chamada paga foi utilizada na validação deste projeto.

## Backups privados na nuvem, opcionais

1. Use um projeto Supabase seu e aplique uma vez `supabase/migrations/001_private_backups.sql` e depois `002_zip_backups.sql` (quem já usa a nuvem aplica só a 002).
2. Crie o usuário no Supabase Auth; o aplicativo possui entrada para conta existente, sem fluxo de cadastro/recuperação de senha nesta versão.
3. Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` antes do build. São configurações públicas; nunca use uma chave `service_role` no navegador.
4. Para autenticar a API de IA, configure também `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `ALLOW_LOCAL_AI=false` no servidor.
5. Refaça `npm run build`, reinicie e entre em **Preferências e dados**.

O SQL cria tabela e bucket privados com regras por usuário. Cada envio cria uma cópia manual imutável, no mesmo `.zip` da exportação local. A tela lista as cinco cópias mais recentes; as antigas em `.json` continuam restauráveis. Restaurar substitui os dados locais; não existe mesclagem automática entre aparelhos. Cada cópia na nuvem aceita até 45 MB, limite igual no bucket, na tabela e na tela; para acervos maiores use a exportação local.

A integração está implementada, mas não foi testada contra um projeto real. Antes de disponibilizar para terceiros, valide as regras com dois usuários diferentes e configure limites financeiros no provedor de IA.

## Hospedar

### Para testadores, no GitHub Pages

O app funciona sem servidor próprio; ficam desligadas só a IA e a nuvem.

1. Uma vez: no repositório, **Settings → Pages → Source → GitHub Actions**.
2. A cada versão: **Actions → Publicar → Run workflow**. Os testes rodam antes, e uma falha impede a publicação.

O endereço é `https://<dono>.github.io/<repositório>/`; se o repositório se chamar `<dono>.github.io`, o app fica na raiz, `https://<dono>.github.io/`. Os dados de cada pessoa ficam no navegador dela, presos ao endereço: ao trocar de endereço, exporte um backup no antigo e restaure no novo. Para gerar a mesma versão no computador, defina `BASE_PATH` (por exemplo, `/Compasso/`) antes de `npm run build`.

### Com IA, em servidor próprio

`npm start` serve o conteúdo de `dist` e `/api` no mesmo processo. Por padrão escuta apenas `127.0.0.1`; atrás de um proxy na mesma máquina isso é suficiente. A hospedagem precisa de HTTPS, variáveis de ambiente e um processo Node persistente. Configure `HOST` e `PORT` conforme seu ambiente.

Há um Dockerfile de duas etapas, com usuário sem privilégios e porta 4188:

```sh
docker build -t compasso .
docker run --rm -p 127.0.0.1:4188:4188 --env-file .env compasso
```

Para nuvem no frontend, passe as duas variáveis `VITE_SUPABASE_*` como `--build-arg`. Em produção configure explicitamente `ALLOW_LOCAL_AI=false`. Não envie `.env` ao controle de versão. O container não foi executado nesta sessão; foi validado o servidor Node local.

## Verificação e organização

```powershell
npm test
npm run build
```

Os testes cobrem contagem de prática, agendamento de áudio com relógio simulado, recuperação de capturas, formato e análise de gravações, integridade de backup, movimentação de anotações, preservação de registros vinculados, renderização/cancelamento de PDF e fronteiras da API. Os testes de IA usam respostas simuladas do provedor.

### Testes de ponta a ponta

```powershell
npm run test:e2e
```

Abre o aplicativo de verdade (servidor Vite na porta 5240) e percorre os caminhos principais em duas telas, computador e iPad de 12,9" em pé com toque: adicionar uma peça com PDF e ver a página desenhada, anotar com caneta, marca-texto e texto (desfazer, refazer, recarregar, apagar), marcar um trecho e praticá-lo com o metrônomo até aparecer em Evolução, sair da prática no meio, endereços `#/…` com Voltar e Avançar, exportar o backup .zip e restaurá-lo em outro perfil de navegador, registrar uma aula com áudio, manter o tema escolhido e abrir todas as telas com um acervo completo. Também cobre defeitos já corrigidos: avisos que não cobrem a barra da partitura, a ferramenta Texto, Espaço na prática em tela cheia, rotinas em tela cheia, notas não salvas, a virada do dia em Hoje, contraste no tema escuro e o leiaute em celular e no iPad de 11". Cada teste começa com o armazenamento vazio. Quando um defeito conhecido ainda não tiver correção, marque o teste com `test.fixme`; depois da correção, troque por `test` para que ele volte a ser verificado.

Os testes usam o navegador já instalado no computador; nada é baixado. É preciso ter o **Google Chrome** instalado. Para usar o **Microsoft Edge**, defina `E2E_BROWSER=msedge`:

```powershell
$env:E2E_BROWSER = 'msedge'; npm run test:e2e
```

O `npm run dev` pode continuar aberto: os testes usam a porta 5240, separada da 5188. Se algum teste falhar, `npx playwright show-report` abre o relatório com captura de tela e rastro do passo que falhou. Os arquivos ficam em `e2e/`; `playwright-report/` e `test-results/` não vão para o controle de versão.

Os comandos `npm run dev` e `npm run build` preparam automaticamente os recursos auxiliares do PDF.js em `public/pdfjs/<versão>`. Eles incluem decodificadores de imagens digitalizadas (JPEG2000/JBIG2), fontes e perfis de cor. Preserve essa pasta no pacote publicado: sem esses recursos, certos PDFs podem ficar em branco. O build de produção inclui esses arquivos no cache offline.

| Pasta/arquivo                          | Responsabilidade                                    |
| -------------------------------------- | --------------------------------------------------- |
| `src/domain.ts`, `src/db.ts`           | Tipos, validações e banco local versionado          |
| `src/components`                       | Telas e fluxos da aplicação                         |
| `src/practice`                         | Linha do tempo e metrônomo Web Audio                |
| `src/backup.ts`, `src/score-export.ts` | Portabilidade dos dados e exportação de PDF         |
| `server`                               | API de IA autenticada e servidor de produção        |
| `supabase/migrations`                  | Estrutura opcional de backups privados              |
| `scripts/service-worker.mjs`           | Cache offline gerado a partir do build              |
| `tests`                                | Testes automatizados e arquivos sintéticos de teste |
| `e2e`, `playwright.config.ts`          | Testes de ponta a ponta no navegador                |

Veja [IMPLEMENTACAO.md](./IMPLEMENTACAO.md) para resultados e limitações, [ARQUITETURA.md](./ARQUITETURA.md) para a visão de longo prazo, [PESQUISA_APPS.md](./PESQUISA_APPS.md) para referências e [HANDOFF_CLAUDE.md](./HANDOFF_CLAUDE.md) para continuidade por outro assistente.
