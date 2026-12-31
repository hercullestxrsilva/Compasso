# Estado da implementação · 27/12/2026

## Harmonia em trilhas e círculo das quintas

- **Trilhas** (`level.ts`, `course.ts`): cinco, com 21 níveis; os nove que existiam ficaram em Harmonia e Jazz, com os mesmos exercícios, endereços e resultados. O número do nível agora é dentro da trilha.
- **Fórmulas em graus** (`theory.ts`): intervalos, escalas e modos. `chords.ts` ganhou suspensos, sextas, extensões, alterações e empréstimos do tom menor.
- **Círculo** (`Circle.tsx`, `CircleBoard.tsx`, `drills-circle.ts`): doze botões HTML sobre um SVG. Sem os nomes, cada lugar é lido como uma posição do relógio, para não entregar a resposta.
- **Perguntas** (`kit.ts` e `drills-*.ts`): `LineJudge` confere notas em ordem, em qualquer oitava. Qualquer pergunta pode ter som.
- **Revisão espaçada** (`review.ts`): calculada dos resultados que já existem, sem migração. Várias rodadas no mesmo dia valem uma, a última.
- **Fontes** (`materials.ts`): autor, licença, uso comercial, adaptação e data da conferência. Nada foi copiado delas; ver [PLANO_HARMONIA.md](PLANO_HARMONIA.md).
- **Corrigido:** “Só pelos graus” (II–V–I) escolhia vizinhos errados em Fá♯ e Ré♭, porque a lista de tons do menu não está em ordem circular.
- **Limites:** só em português; a dificuldade não se ajusta aos erros de cada pergunta; ritmo, canto e improviso não são avaliados.
- **Pendente de validação física:** piano MIDI real.

## Versão para testadores

- **Por link:** `.github/workflows/publicar.yml` publica no GitHub Pages, só quando acionado à mão. `BASE_PATH` define a pasta do site; ícones, vozes, PDF.js, manifesto e service worker acompanham.
- **Primeiro acesso** (`Welcome.tsx`): “Comece por aqui” aparece em Hoje enquanto não há peça, sessão, aula nem tarefa.
- **Relato de problema:** Preferências → Sobre o Compasso → Copiar informações (versão, navegador, tela e MIDI). Nada é enviado pelo app.
- **Verificado** a partir de uma cópia limpa, no Edge, com um servidor de arquivos na pasta `/Compasso/`: PDF desenhado, nenhum arquivo ausente e reabertura sem servidor. Falta conferir no endereço público e no iPad.

## Harmonia e jazz

- Nova tela **Harmonia** (`#/harmonia/<exercício>/<tom>`), com nove níveis em `src/harmony/course.ts`: textos e quadro de acordes são funções do tom, e nada é escrito à mão para um tom só.
- **Acordes** (`chords.ts`): grafia pela escala do tom (Mi♯ em Fá♯, por exemplo), funções, dominantes secundários, SubV7 e o campo do relativo menor. **Condução de vozes** (`voicings.ts`): cada mão procura a posição mais próxima da anterior dentro de uma faixa do teclado.
- **Partituras** (`scores.ts`, 37 receitas): cada uma recebe o tom e devolve uma peça no formato de livro, que passa pelo mesmo leitor dos arquivos importados. Os testes escrevem todas nos doze tons e conferem extensão, abertura da mão (até uma oitava) e que as mãos não se cruzam.
- **Mesa:** `SightReading` com `study.harmony`; preferências em `compasso.harmony`. O formato de livro ganhou `chords`, e a notação desenha as cifras em uma linha só, acima de tudo; em telas estreitas, uma cifra larga empurra a vizinha.
- **Perguntas** (`drills.ts`, `Drill.tsx`): rodadas com semente. `ChordJudge` aceita qualquer oitava, ordem e, quando há, mais de uma resposta. Uma tecla errada ou uma dica tira o “de primeira”.
- **Dados, sem migração:** `Reading.use` ganhou `'harmony'`, com livro `harmonia` e peça `<exercício>.<tom>`; nas perguntas, `bars` é o número delas. Versões antigas do app recusam um backup com esse valor.
- **Conteúdo:** explicações próprias, a partir das fontes listadas em `materials.ts`. Melodias de domínio público: tema da Nona de Beethoven, “Ah! vous dirai-je, maman” e “When the Saints”. Nenhum standard protegido foi incluído.
- **Limites:** cinco fórmulas de acompanhamento em 4/4 e uma em 3/4, sem suingue na conferência; tom menor só como relativo; os níveis são do Compasso, não de um currículo oficial.
- **Pendente de validação física:** piano MIDI real.

## Importar pasta de partituras

- **Repertório → Importar pasta** (`src/score-folder.ts`, `ScoreFolder.tsx`): percorre a pasta e as subpastas, oito por vez, e transforma cada PDF em peça. A pasta e os arquivos já oferecidos ficam em `handles`, só neste dispositivo e fora do backup.
- Repetidos são reconhecidos por nome e tamanho; só arquivos de mesmo tamanho e nome diferente são lidos para comparar, porque ler pode significar baixar da nuvem.
- O conteúdo é conferido antes de gravar (assinatura `%PDF-`, até 100 MB). Uma falha não interrompe as outras e o arquivo volta a ser oferecido depois.
- Verificado com uma pasta real do Google Drive para computador (Edge, Windows): listagem completa e importação de dois arquivos.

## Peça inteira e trechos difíceis em Praticar

- **Praticar → Tocar uma peça inteira** (`PieceDesk.tsx`, `PieceNotes.tsx`, `PassagePicker.tsx`, `Diagnosis.tsx`): usa a mesa da Leitura (`SightReading` com `study.piece`). Para ela, a peça é um livro virtual, `piece:<id>`, com a peça inteira e um item por trecho (`src/practice/piece-study.ts`).
- **Modo Livre** (`follow.ts`): alinha as teclas à partitura pelo caminho de menor custo, com custos para tecla a mais, nota deixada, volta e salto. Os estados das notas só são decididos no fim, com a execução toda. Volta para repetir compassos conta como parada onde o estudante travou. Se menos do que o esperado for reconhecido, o app diz que não é a peça.
- **Repetições no modo Livre:** a volta de `:|` ao `|:` e o pulo da casa 1 para a 2 são caminhos quase sem custo, tirados de `Measure.repeatFrom`, `repeatTo` e `ending`. A execução é dividida em passagens: uma nota que falta em uma delas conta como corrigida, e só a que falta em todas, como não tocada. O tempo entre a última nota de uma passagem e a primeira da seguinte fica fora da medida de regularidade (`Judge.breaks`). D.C. e D.S. não existem no formato. Um `:|` no último compasso encerra a execução na primeira vez.
- **Arquivo de uma peça só** (`PieceNotes.tsx`): vai para o repertório sem virar livro da Leitura. `titleKey` reconhece a peça que já existe quando o título difere apenas em numeração, hífens ou compositor; títulos parecidos não são unidos.
- **Nota do compasso** (`diagnosis.ts`): notas erradas, deixadas ou só achadas depois, sobre no máximo 12 notas, para que dois erros sempre contem; menos 25 pontos por parada (até duas); menos a queda de andamento acima de 15% em relação à peça (50% nos dois últimos compassos, onde é comum alargar). Os limites são do app, escolhidos com execuções simuladas, e podem precisar de ajuste com um piano real.
- **Dados, sem migração:** `Piece.notes` guarda as notas da peça; `Reading` ganhou `use: 'piece'`, `mode: 'free'`, `perBar` e `passages`. Tudo opcional e incluído no backup. Os trechos são `Segment` comuns, reconhecidos pelos compassos escritos ("5–6", "c. 5 a 6"), e as sessões são ligadas à peça ou ao trecho.
- **BWV 939** (`included.ts`): as 179 notas foram comparadas com o arquivo MIDI da mesma edição (altura, início e duração). É uma só fonte; outras edições não foram consultadas.
- **Pendente de validação física:** piano MIDI real. Importar MusicXML permitiria trazer outras peças sem transcrição manual.

## Leitura à primeira vista

- Nova tela **Leitura** (`#/leitura`): gerador próprio com semente (`src/sightreading/generator.ts`), dez níveis (`levels.ts`), notação em SVG com VexFlow 5 (MIT; fonte Bravura, SIL OFL) carregada só nessa tela, conferência das notas (`judge.ts`) e entrada Web MIDI (`midi.ts`).
- A melodia segue um plano de acordes por compasso, com graus conjuntos predominantes, saltos que voltam, sensível elevada nos tons menores e final na tônica. As mãos nunca se cruzam: a direita fica do Dó central para cima.
- Com metrônomo, o instante de cada tecla vem do relógio da mensagem MIDI e desconta a latência de saída do áudio. No tempo = até 18% do pulso (entre 80 e 160 ms). Fora do tempo, mas reconhecida = até 45% (entre 200 e 450 ms); vale meio ponto. São limites do app, não de um exame.
- Migração local v5 (`readings`), incluída no backup; backups anteriores continuam aceitos. O tempo é gravado em uma sessão por período de leitura (intervalos menores que 15 min).
- **Peças de livro** (`book.ts`, `books.ts`, `page.ts`, `BookPicker.tsx`): importação de um `.json` com as mãos em texto, conferido por inteiro na entrada. A notação ganhou anacruse, troca de compasso, armadura fora do padrão, clave por mão, acidentes como impressos, repetições, ligaduras de frase e dinâmicas; depois, duas vozes por pauta, tercinas, mudanças de clave e de armadura, ligaduras em parte de um acorde, marcas (acento, marcato, staccato, tenuto, fermata), casas de 1ª e 2ª vez e ritornelo no meio do compasso (`Measure.into`; a contagem segue sem recomeçar). Migração local v6 (`readingBooks`), incluída no backup; o resultado guarda livro e peça no lugar de nível e tom, e não entra na sugestão de nível.
- **Livros de técnica** (`"use": "warmup"`): abas do Aquecimento, em `#/aquecimento/<livro>/<número>`. `SightReading` recebe `study` e troca o seletor, os textos, as preferências (`compasso.studies`) e o título da sessão; `Reading.use` separa os resultados do histórico da Leitura. Sem migração: os campos são opcionais no banco e no backup. `tempo.bpm` é opcional: sem ele, o andamento é um campo de BPM, e `PieceProgress.lastBpm` traz o último usado em cada peça. Quiálteras de 3, 5, 6 e 7 notas; ligaduras e dinâmicas desviam dos números, dos dedos e umas das outras.
- **Livro que vem com o app** (`included.ts`): Czerny-Germer, partes I e II (82 estudos), em `czerny-germer-1.json` e `-2.json`; domínio público (Germer, 1837–1913). Não entra no banco: a aba some quando a pessoa já tem um livro com o mesmo título, e importar o arquivo reaproveita o id e os resultados.
- O formato ganhou fusas, dois pontos de aumento, linha de 8va, apojaturas e trinados. Os adornos são aceitos e ignorados pela conferência. Pulsos lentos demais são contados na figura menor (`pulseAt`).
- **Quebra de linhas:** se um compasso cheio deixaria todas as linhas curtas, cada linha recebe quantos compassos couberem, e a anacruse não fica sozinha na dela; em telas estreitas a partitura diminui até as notas caberem (antes, as últimas podiam sair da folha).
- Quando as duas mãos têm a mesma tecla no mesmo instante, um toque vale para as duas notas.
- Em **No meu tempo**, a nota certa em outra oitava tem um aviso próprio. Nos estudos com dedilhado, erros concentrados nas passagens do polegar viram o conselho do resultado.
- **Andamento e regularidade** (`timing.ts`, `Pace.tsx`): medidos com o instante das mensagens MIDI, e não com o relógio do áudio, que anda em saltos. As notas de um mesmo instante contam pela média, e cada intervalo é comparado com a mediana dos vizinhos (quatro de cada lado), para que uma mudança gradual de andamento não vire irregularidade. Um intervalo 1,8 vez maior que o pulso em volta é uma parada. As frases sobre polegar e andamento exigem uma diferença de 2,5 erros padrão; em execuções simuladas com irregularidade ao acaso, cada uma apareceu sem motivo em até cerca de 3% das vezes. `Reading` ganhou `playedBpm`, `variation` e `pauses`, opcionais no banco e no backup, sem migração. Não foi testado com um piano real.
- `livros/` está no `.gitignore`: transcrições de obras protegidas não vão para o repositório. Os testes usam peças inventadas.
- Os níveis são do Compasso e não equivalem a graus oficiais (ABRSM ou outros).
- **Pendente de validação física:** piano MIDI real, por cabo e por Bluetooth. Os testes usam um piano simulado.

## Desafios de estudo inspirados no GymRats

- **Evolução → Desafios**, com atalho em Hoje: metas pessoais por dias ou minutos, período e objetivo musical, mínimo de prática, teto diário, calendário e marcos de progresso. As sessões existentes contam automaticamente; o aluno pode registrar estudos feitos fora do app, retirar registros manuais e arquivar/restaurar desafios.
- **Competição em aparelhos distintos:** interface de conta, criação de grupo, código de convite, publicação explícita de sessões, registros manuais compartilhados, diário e classificação. Empates compartilham posição; o histórico privado não é enviado. O participante pode sair do grupo, e o criador pode excluí-lo mediante confirmação.
- Migração local v4 e backup ZIP incluem desafios pessoais e seus registros. Backups anteriores continuam aceitos. Grupos online pertencem à conta e não entram no backup local.
- Migração PostgreSQL `003_piano_challenges.sql`: autorização por identidade e participação, regras fixas, acesso direto às tabelas fechado, publicação idempotente e retirada que impede republicação involuntária. Testada executando o SQL em PGlite com contas e papéis distintos.
- Validação: **272 testes da suíte completa aprovados**, seguidos de **19 testes focados em desafios** (incluindo 3 novos testes de privacidade/integração); **16 testes de navegador aprovados** para desafios, navegação e backup em computador e tela de iPad, com verificação adicional de largura de celular. TypeScript, ESLint e build de produção aprovados.
- **Ainda não ativado em serviço real:** não há configuração Supabase nem hospedagem HTTPS. Confirmação de e-mail, autenticação real, comunicação entre aparelhos pela internet e Safari/iPad físico permanecem pendentes. A classificação usa atualização manual; moderação de participantes, chat e equipes são futuras.

Veja [a avaliação, regras, arquitetura e ativação dos desafios](./MODELO_DESAFIOS.md). As seções abaixo preservam o histórico das entregas anteriores e suas contagens de testes à época.

## Aquecimento

- Nova tela **Aquecimento** (`#/aquecimento`): coleções de escalas e estudos importadas de PDF, com escolha da escala pela forma e pelo ciclo de quintas, prévia recortada da partitura, **Sortear** e **Praticar**.
- Divisão automática dos dois livros usados pelo estudante (12 escalas maiores; 15 menores × 3 formas), reconhecidos pela impressão digital SHA-256 ou pela assinatura da edição; PDFs com títulos de escala no texto também são divididos. Para outros PDFs: um exercício por página ou marcação manual em **Organizar exercícios**. Estudos transcritos (Czerny op. 299, livro 1) entram por **Adicionar livro**; veja Leitura à primeira vista.
- **Escalas do app** (`src/warmups/scale-book.ts`, `ScaleStudies.tsx`): aba fixa em `#/aquecimento/escalas/<tônica>-<forma>`, a primeira a abrir. As 57 escalas são geradas como um livro de técnica (o mesmo texto de `book.ts`), então desenho, conferência e resultados são os da Leitura (`Reading.book = 'escalas'`; uma oitava leva o sufixo `-1`, e as variações, uma letra: `t`, `s`, `d`, `c`). Sem migração; as escolhas ficam em `compasso.scales`. Notas e acidentes vêm dos intervalos de cada forma, e o dedilhado, de uma tabela por mão e tonalidade, conferida com os 2.045 números impressos nos dois livros do estudante: onde o livro dá duas opções, o app usa uma delas; em Si maior, a descida segue a subida (4 no Lá♯), porque o 3 impresso não fecha a passagem. Em terças, sextas e movimento contrário, cada mão usa o dedilhado da própria escala, e o 5º dedo no lugar do polegar na nota extrema; essa parte vem de regra, sem livro para conferir. Terças duplas ficam sem dedilhado: há mais de um usual. O formato de livro ganhou dobrado sustenido e dobrado bemol (`##`, `bb`). O rodízio de **Hoje** conta as escalas tocadas ali.
- Coleções usam peça/partitura/trecho existentes (`Piece.warmup`, `Segment.exercise`, campos opcionais no backup), então metrônomo, sessões, revisão e evolução valem para as escalas. Ficam fora do Repertório; o plano de **Hoje** começa com um aquecimento de 5 min em rodízio.
- Os PDFs têm direitos autorais e não estão no repositório: só as posições medidas das escalas. Testes: unitários (layouts, detecção, plano, rotas) e ponta a ponta com PDFs sintéticos; verificação manual com os arquivos reais em navegador isolado.

## Versão 0.2

Avaliação completa do app, auditoria de usabilidade/visual/acessibilidade (76 achados) e implementação revisada por agentes independentes. Resumo:

- **Segurança e base:** PDF.js 6.3 (corrige GHSA-hq66-cqwq-w95j), Prettier, ESLint, repositório Git.
- **Partitura:** anotações sem distorção (texto e traços iguais na tela e no PDF exportado), histórico único de desfazer/refazer (criar, apagar, mover, editar), PDF em cache com pré-renderização da próxima página, modo "Só Apple Pencil", viragem por teclado e pedal Bluetooth, ajuste à largura/página inteira, pinça, trechos visíveis e tocáveis na partitura, versões renomeáveis, barra de ferramentas em uma linha no iPad.
- **Backup:** `.zip` com a mídia original, sem o teto de 120 MB, restauração verificada (CRC, tamanhos, referências) em uma transação, resumo antes de substituir e aviso de backup antigo.
- **Prática:** tap tempo, volume, metrônomo desligável, painel legível à distância, recomeçar repetição e retomar com contagem, revisão espaçada a partir da avaliação, oferta de atualizar o BPM do trecho, configuração lembrada por trecho, rotinas que avançam sozinhas, peça inteira, gravação de tentativa ligada à sessão, transporte visível em tela cheia.
- **Hoje/Evolução:** plano do dia, meta semanal, andamento por trecho em gráfico, comparação de duas tentativas, "Preparar próxima aula" por período.
- **Aulas:** tempo das notas congelado ao começar a escrever, ±5 s, confirmação antes de substituir áudio, recuperação de gravações para a aula ou tentativa certa, edição de aula, perguntas da IA guardadas, correspondência de evidências tolerante no servidor.
- **Navegação e visual:** endereços por tela (Voltar do Safari funciona), aviso antes de sair durante gravação/prática com mini-barra, sistema de tokens, tema escuro, contraste AA, alvos de toque de 44 px, layout do iPad em pé com a partitura ocupando ~80% da largura, telas carregadas sob demanda.
- **Testes:** 224 unitários e 55 de ponta a ponta (computador e iPad com toque).

Ainda não homologado em aparelho físico: iPad com Apple Pencil, microfone real, instalação na tela de início e Safari/WebKit (os testes automatizados usam Chrome). Vista de duas páginas lado a lado ficou para depois.

## Correção: PDF importado em branco

- Reproduzida a página branca na versão anterior com `tests/fixtures/partitura-jpeg2000.pdf`, um documento sintético digitalizado. O console registrava imagem dependente indisponível.
- O build e o servidor de desenvolvimento agora incluem os decodificadores WebAssembly/fallbacks de PDF.js, CMaps, fontes padrão e perfis de cor. Os caminhos usam a versão instalada e os recursos ficam no mesmo servidor e no cache offline.
- Renderização em canvas temporário: a página visível só é substituída quando o desenho termina. Cancelamentos durante carregamento, mudança de página ou zoom não podem sobrescrever uma renderização mais recente.
- Erros de decodificação passam a ser reportados com opção de tentar novamente; o arquivo original é preservado.
- Verificação visual antes/depois no mesmo PDF: conteúdo agora visível; página girada e mudanças rápidas de zoom conferidas. A partitura específica da captura do usuário não estava disponível no navegador de teste; a confirmação nesse arquivo depende de reabri-lo no navegador do usuário.
- Verificação offline: após ativar o novo cache, o servidor isolado foi desligado; a aplicação foi recarregada e o PDF JPEG2000 voltou a exibir o conteúdo usando os decodificadores locais em cache.
- **28 testes em 6 arquivos aprovados**, incluindo quatro regressões de renderização; build aprovado. O fixture foi importado apenas no ambiente isolado `127.0.0.1:4190`, sem alterar o acervo do usuário.

## Navegação e tela cheia da partitura

- Botões de página anterior/próxima e indicação de página foram adicionados acima da partitura; os controles inferiores continuam disponíveis.
- O botão **Tela cheia** amplia a partitura para ocupar o visor, mantém ferramentas e controles à vista e oferece saída por botão ou Esc. Quando a API nativa de tela cheia não está disponível, a interface usa uma ampliação por CSS, inclusive no iPad.
- Verificação em PDF de duas páginas: navegação superior em ambos os sentidos, ampliação, saída pelo botão e por Esc, e largura de 1024 px de iPad. Build TypeScript/Vite aprovado. A implementação não altera partituras ou marcações armazenadas.

## Tamanho do texto e movimentação de anotações

- O formulário de texto permite escolher tamanho de fonte de 10 a 100; textos existentes podem ser selecionados e editados. O tamanho é mantido no backup e na exportação do PDF anotado; anotações antigas continuam com tamanho padrão 20.
- A ferramenta **Selecionar e mover** permite arrastar texto, caneta e marca-texto, inclusive com toque/caneta em telas sensíveis. O deslocamento preserva o formato do traço e impede que ele ultrapasse os limites da página. A barra de seleção reserva espaço fixo, mantendo a partitura parada no primeiro arraste.
- Verificação no navegador isolado com PDF sintético: criação de texto em tamanho 36, movimentação horizontal e vertical no primeiro arraste, edição para tamanho 52 e persistência após recarregar. **31 testes em 7 arquivos e build aprovados.** A validação em iPad físico ainda é necessária.

## Gravação e reprodução no Firefox

- A captura agora prioriza Ogg/Opus quando o navegador suporta o formato, evitando a escolha anterior de WebM no Firefox. A extensão dos blocos recuperados acompanha o formato real.
- Durante a captura, a interface exibe o microfone em uso, nível de entrada e alerta após cinco segundos sem sinal. Com mais de uma entrada disponível, é possível escolher o dispositivo para a próxima gravação. O cronômetro usa tempo real decorrido.
- Em **Evolução → Minhas gravações**, os arquivos existentes podem ser baixados ou convertidos para uma nova cópia WAV com duração definida; o original é preservado. A conversão verifica decodificação e sinal, não cria uma cópia quando não há áudio audível e limita o tamanho a 100 MB.
- Validação: WAV sintético de três segundos importado e convertido pela interface em origem isolada; ambas as versões exibiram duração e faixa navegável. Os **34 testes em 8 arquivos** e o build passaram. A tentativa de reproduzir áudio no navegador integrado encerrou a aba, como já ocorrera antes; a audição real e a captura no Firefox do usuário ainda precisam de teste no próprio dispositivo.

Foi entregue o Compasso 0.1, uma aplicação funcional local, não apenas uma maquete. O projeto usa React/TypeScript/Vite, IndexedDB/Dexie, PDF.js, SVG/Pointer Events, Web Audio e uma API Fastify opcional. O código está organizado por domínio para evoluir sem introduzir microsserviços prematuramente.

## Disponível

| Área        | Entrega                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repertório  | Cadastro, edição, exclusão, busca, etiquetas e três estados de estudo                                                                                         |
| Partituras  | PDF/imagem local, versões preservadas, paginação, zoom e exportação de PDF anotado                                                                            |
| Marcações   | Caneta, marca-texto, texto com tamanho ajustável, seleção e movimentação, apagar, desfazer/refazer e visibilidade por camada                                  |
| Trechos     | Seleção retangular, compassos informados pelo usuário, mão, objetivo, dificuldade, BPM e data de revisão                                                      |
| Prática     | Foco visual no trecho, metrônomo, compassos/subdivisões, repetição por segundos ou compassos, preparação, descanso, progressão de BPM e compassos silenciosos |
| Rotinas     | Lista ordenada de trechos com minutos, reordenação e preparação manual de cada passo                                                                          |
| Histórico   | Tempo ativo sem descansos/preparação, repetições concluídas, percepção e observação; sessão parcial salva periodicamente                                      |
| Aulas       | Registro, áudio importado, gravação via microfone, reprodução nativa com velocidade e notas com tempo                                                         |
| IA          | Endpoints reais de transcrição e resumo, propostas com evidência e aceitação humana; ativação depende de chave e autenticação                                 |
| Recuperação | Blocos de gravação a cada 3 segundos em IndexedDB e recuperação de captura interrompida                                                                       |
| Evolução    | Sessões, revisões por trecho, gravações de execução e exportação de pauta para próxima aula                                                                   |
| Dados       | Backup/restauração validada e transacional com mídias; solicitação de persistência e estimativa de armazenamento                                              |
| Nuvem       | Código e SQL para backups manuais privados em Supabase, com login de conta existente                                                                          |
| Instalação  | Manifesto, ícones, fontes locais e cache offline; servidor Node de produção e Dockerfile                                                                      |

## Validação realizada

- `npm test`: **34 testes, 8 arquivos, todos aprovados** após os ajustes de gravação.
- `npm run build`: TypeScript e compilação de produção aprovados. Avisos não bloqueantes de anotações de otimização de uma dependência Zod.
- Servidor de produção: página inicial e `/api/status` retornaram HTTP 200. Corrigido o uso da API de cabeçalhos do plugin de arquivos estáticos; teste de regressão verifica cabeçalhos e mais de 30 acessos sem o limite reservado à IA.
- Navegador: cadastro de peça de teste, importação de PDF sintético de duas páginas, desenho sobre a partitura e seleção de trecho.
- Navegador: ciclo a 120 BPM com 1 compasso, 2 repetições, preparação e descanso. A sessão terminou e registrou corretamente **4 segundos ativos**, excluindo preparação e pausa; observação persistida no histórico.
- Navegador: cadastro de aula, nota manual, transcrição manual e resposta explícita de indisponibilidade da IA sem credenciais.
- Navegador: upload de áudio sintético, exibição do player e controles. **Ao acionar a reprodução, a aba do navegador integrado encerrou inesperadamente**; não foi possível confirmar a reprodução. Validar em Chrome/Safari e no aparelho físico antes de considerar áudio homologado.
- Layout inspecionado nas dimensões 1366×1024 e 1024×1366, relacionadas ao uso de tablet. Isso não equivale a testar Safari/iPadOS/Apple Pencil.
- Verificação adicional em 390×844 sem rolagem horizontal na tela de prática. Navegação lateral fechada removida da interação e da árvore de acessibilidade. A exportação de backup acionada pela interface retornou confirmação, mas o salvamento do arquivo pelo navegador integrado não foi confirmado.
- Produção: interface indicou preparação offline concluída. O servidor foi desligado e a aba recarregada: a aplicação abriu pelo cache. Servidor reiniciado após o teste.
- Nenhum microfone real foi acionado, nenhum áudio pessoal foi enviado e nenhuma API paga foi chamada.

Os exemplos de QA ficam apenas no banco do navegador usado para desenvolvimento em `127.0.0.1:5188`. O endereço de produção `127.0.0.1:4188` começa sem dados fictícios. Os arquivos em `tests/fixtures` são sintéticos, sem valor como material didático.

## Limitações conhecidas

1. **Não há publicação HTTPS nem validação em iPad físico.** A instalação PWA, pressão/rejeição de palma, áudio em interrupções e retomada após suspensão devem ser testados no dispositivo.
2. O armazenamento é local por origem. A nuvem é backup manual; sincronização automática, resolução de conflitos e colaboração do professor permanecem futuras.
3. IA e Supabase não foram validados em serviços reais por falta das configurações. Autenticação/limites e interpretação de respostas foram testados com dados simulados.
4. A gravação é salva em blocos; o último bloco pode se perder em encerramento abrupto. Um fragmento recuperado pode ter metadados incompletos, dependendo do codec e do navegador. A recuperação precisa de teste real com Safari e gravações longas.
5. A sessão de prática tem checkpoints a cada aproximadamente 5 segundos de execução. Uma queda abrupta pode perder o período desde o último checkpoint e permanece registrada como parcial. Não há retomada automática de uma sessão após recarregar.
6. Pausar e continuar mantém a posição do metrônomo sem uma nova contagem de preparação. A seleção do PDF é visual e manual, sem entendimento das notas.
7. Uma seleção criada pela interface é um retângulo em uma página. Seleção contínua entre sistemas/páginas e andamento diferente por subtrecho ainda não existem.
8. A exportação de PDF usa fonte Helvetica padrão: caracteres sem suporte podem virar `?`. PDFs com rotações incomuns, CropBox deslocado, senha, grande volume ou formulários precisam de uma bateria específica de testes. As camadas são achatadas no PDF exportado; o original local continua preservado.
9. Limites de tamanho são explícitos na interface. O backup é um `.zip` com as mídias originais (até 4 GB, sem zip64), verificado por CRC e restaurado em uma única transação; cada cópia na nuvem aceita até 45 MB. No Safari o `.zip` pode ficar inteiro na memória durante a exportação: acervos grandes precisam de teste no iPad. A nuvem ainda guarda cópias inteiras, não objetos individuais.
10. Rotinas não avançam automaticamente. Revisões têm datas manuais, sem algoritmo adaptativo ou notificações em segundo plano.
11. A recuperação de senha/cadastro, gestão de cotas por usuário, orçamento persistente de IA, processamento longo com fila e limpeza programada de backups não estão implementados. O serviço atual é voltado a uma instalação pessoal inicial.
12. Dockerfile preparado, mas não executado. Não foi criado repositório remoto, CI externo ou deploy.

## Próximas entregas recomendadas

1. Disponibilizar HTTPS em infraestrutura do usuário e homologar iPad: páginas grandes, anotação com Apple Pencil, áudio, instalação, offline, interrupções e restauração entre aparelhos.
2. Configurar Supabase e IA, testar isolamento entre dois usuários e o caminho completo de uma aula real com autorização do usuário.
3. Melhorar gravação/transcrição longa com fila, divisão em blocos, deduplicação, progresso, cancelamento e controle de custo.
4. Sincronização incremental com fila local, revisão de conflitos e mídias por objeto; substituir snapshots para uso cotidiano entre aparelhos.
5. Exportação PDF mais fiel com fontes Unicode, seleção multipágina, pedal Bluetooth e modo tela cheia de partitura.
6. Rotinas com continuidade, revisões espaçadas, convite de professor e análise opcional de execução/MIDI apenas após estabilizar a base.
