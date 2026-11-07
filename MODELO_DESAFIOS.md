# Desafios de estudo do Compasso

Modelo e primeira implementação — 12/10/2026.

Prioridades confirmadas: constância pessoal, metas de estudo e competição entre participantes, cada pessoa usando seu próprio aparelho. A avaliação do GymRats abaixo usa sua documentação oficial; não houve teste do aplicativo instalado.

## O que aproveitar do GymRats

O GymRats organiza desafios com convites, classificação, equipes e interações sobre registros de atividade. Esse ciclo — combinar uma meta, estudar, registrar e acompanhar os colegas — se adapta bem ao piano. As funcionalidades sociais e o sistema de pontos são descritos na [página oficial de recursos](https://www.gymrats.app/features).

| Referência                                    | Adaptação ao piano                                                         | Estado nesta entrega                                                |
| --------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Desafios com duração e convites               | Um compromisso de estudo pessoal ou em grupo, com regras iguais para todos | Interface e banco implementados; grupos dependem de ativação online |
| Pontuação por dias ativos                     | Um dia conta uma vez ao atingir um mínimo de prática ativa                 | Implementado                                                        |
| Pontuação por minutos e limites               | Somar o tempo, com teto diário para a classificação                        | Implementado                                                        |
| Registro de atividade e acompanhamento social | Sessões do Compasso e registros manuais em um diário do desafio            | Implementado; publicação explícita nos grupos                       |
| Incentivo e conquistas                        | Calendário e marcos: primeiro passo, metade da meta e compromisso cumprido | Implementado                                                        |
| Equipes, comentários e chat                   | Turmas, duplas de estudo e incentivo entre colegas                         | Evolução futura                                                     |
| Pontos diferentes por atividade               | Distribuir a prática entre leitura, técnica, repertório e revisão          | Evolução futura; requer critérios claros                            |

No GymRats, vários registros no mesmo dia contam como um único dia ativo. O produto também oferece contagem de registros, minutos e pontos personalizados. No Compasso escolhemos dias e minutos, evitando premiar apenas a fragmentação de uma sessão. [Modos de pontuação do GymRats](https://help.gymrats.app/en/articles/10542294-scoring-modes).

O limite diário é uma adaptação do mecanismo de limites de pontuação do GymRats, que também oferece limites semanais, mensais e totais. Aqui, o teto torna a competição por minutos menos dependente de quem tem mais tempo livre. [Limites de pontuação do GymRats](https://help.gymrats.app/en/articles/12659997-scoring-limits).

Minha recomendação para piano é competir por regularidade, preservando a avaliação musical para o aluno e o professor. BPM, dificuldade da peça e quantidade de páginas não medem qualidade de execução. Os números de 10 minutos e 45 minutos abaixo são padrões editáveis de produto, não recomendações pedagógicas universais.

## Experiência entregue

Abra **Evolução → Desafios**, ou **Hoje → Abrir desafios**.

1. Crie um desafio com título, objetivo musical, datas e meta.
2. Comece pelo modelo sugerido: estudar em **5 dos próximos 7 dias**, por pelo menos **10 minutos por dia**. Os dias de descanso são livres.
3. As sessões locais já registradas dentro do período contam automaticamente no desafio pessoal. O relógio de estudo, o metrônomo, os trechos e os aquecimentos usam o mesmo histórico.
4. Use **Registrar estudo fora do app** para tempo ainda não salvo no histórico. Informe data, minutos e uma observação. Esse registro conta apenas no desafio escolhido.
5. Acompanhe o calendário, a barra da meta, os marcos e o diário. Arquive e restaure desafios pessoais sem apagar seus registros.
6. Com a conexão online ativada, crie uma conta ou entre nela, marque a opção de competir e copie o código de convite. Cada participante entra na própria conta, no próprio aparelho.
7. Clique em **Publicar sessões** para contribuir com a classificação. O outro participante usa **Atualizar classificação** para buscar os registros novos. Não há atualização em tempo real nesta versão.

Não são adicionados participantes, pontuações ou estudos fictícios ao acervo do usuário.

## Regras de pontuação

| Regra                    | Comportamento                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Período                  | De 1 a 366 dias, com início e fim inclusivos                                                                             |
| Dia ativo                | Soma das sessões e registros daquele dia atinge o mínimo configurado; soma no máximo 1 ponto                             |
| Minutos                  | Soma os segundos do dia, converte para minutos inteiros e aplica o teto diário; padrão de 45, ajustável até 120          |
| Tempo real               | O diário mostra o tempo registrado, mesmo quando a pontuação por minutos atingiu o teto                                  |
| Empate                   | Mesma pontuação recebe a mesma posição, como 1º, 1º, 3º                                                                  |
| Fuso                     | Fixado ao criar o desafio; todos pontuam segundo esse mesmo fuso                                                         |
| Sessões na virada do dia | O tempo é atribuído à data de início da sessão                                                                           |
| Sessões parciais         | O tempo ativo salvo conta; preparação e descanso não contam                                                              |
| Retroativos              | Registros passados dentro do período são aceitos, inclusive depois do fim; a classificação encerrada ainda pode mudar    |
| Duplicação               | A mesma sessão republicada não soma outra vez; cada participante possui seus próprios identificadores                    |
| Retirada                 | Um registro retirado do grupo não volta automaticamente na próxima publicação                                            |
| Regras fixas             | Meta, período, mínimo, teto e fuso ficam fixos após a criação                                                            |
| Confiança                | O registro é declarado pelo participante. O app não prova presença ao piano, qualidade musical ou autenticidade do tempo |

Nos desafios por dias, o teto de minutos não altera a contagem de dias. Nos desafios por minutos, sessões abaixo do mínimo diário ainda contribuem minutos; o mínimo define apenas a marcação de dia ativo no calendário. A meta é um marco de progresso: a classificação continua somando durante o período mesmo depois de alcançá-la.

Evite registrar manualmente o mesmo tempo que já consta de uma sessão. O app elimina duplicações por identificador, mas não consegue reconhecer que duas declarações diferentes representam o mesmo estudo.

## Arquitetura

```mermaid
flowchart LR
  P[Prática e relógio de estudo] --> S[Histórico local de sessões]
  S --> L[Desafios pessoais / IndexedDB]
  M[Registro manual] --> L
  L --> B[Backup ZIP]
  S --> C[Publicar data e tempo]
  C --> A[Supabase Auth + funções PostgreSQL]
  G[Registro manual do grupo] --> A
  A --> D[Desafios, membros e registros compartilhados]
  D --> R[Classificação em cada aparelho]
```

- `src/challenges/model.ts`: validação, calendário, conversão das sessões e cálculo único da classificação.
- `src/challenges/cloud.ts`: integração com as funções do banco, validação da resposta e publicação sem notas privadas.
- `src/components/Challenges.tsx`: fluxo pessoal e em grupo, convites, conta, diário e classificação.
- `src/db.ts`: migração local v4, com tabelas de desafios e registros manuais; as sessões continuam no histórico existente.
- `supabase/migrations/003_piano_challenges.sql`: desafios, membros e registros online; acesso somente por funções que verificam identidade e participação. Acesso direto às tabelas fica fechado.

O banco online determina a autoria a partir da conta autenticada. Participantes não podem alterar regras nem retirar registros de outra pessoa. Um participante pode sair e retirar seus dados daquele grupo; o criador pode excluir o desafio inteiro mediante confirmação. Os históricos pessoais permanecem nos aparelhos.

As sessões são publicadas de forma incremental e idempotente. Um aparelho não substitui o conjunto de registros do outro. A classificação é calculada no cliente a partir dos registros autorizados pelo servidor; não há pontuação editável enviada pelo participante. Para grupos maiores, evoluir para agregação e paginação no servidor.

## Privacidade, offline e backup

A publicação de uma sessão envia somente identificador, data e segundos de prática. O grupo vê o nome escolhido pelo participante e os registros publicados. Não são enviados títulos de partituras, áudios, notas privadas, orientação do professor ou dados do metrônomo. A observação de um registro manual em grupo é compartilhada, como informado no formulário.

Desafios pessoais funcionam offline e entram no backup ZIP. Backups antigos continuam aceitos, com as novas tabelas vazias. Grupos ficam na conta online e não são copiados no backup local. O histórico completo, as partituras e os arquivos ainda não possuem sincronização automática entre aparelhos.

Sem conexão, é possível continuar estudando e salvar sessões localmente. A publicação no grupo é feita depois, por ação do participante. Não há fila automática para publicar registros manuais de grupo offline nesta versão.

## Ativação da competição entre aparelhos

O código está implementado, mas **não há projeto Supabase configurado nem uma implantação HTTPS nesta instalação**. A competição online não foi validada em um Supabase real.

1. Use um projeto Supabase com autenticação por e-mail/senha habilitada. Configure o endereço público do Compasso no Site URL e nas URLs permitidas de autenticação.
2. Aplique as migrações pendentes de `supabase/migrations` na ordem. Em um banco que já recebeu `001` e `002`, aplique apenas `003_piano_challenges.sql`.
3. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no ambiente de build. Use apenas a chave pública/anon no navegador; a chave de serviço não pertence ao frontend.
4. Gere o build e disponibilize o Compasso em HTTPS. Cada pessoa acessa o mesmo endereço no computador ou iPad e entra com sua própria conta. Não é necessário ativar IA para usar desafios.
5. Faça a validação com duas contas: criar, convidar, entrar, publicar de aparelhos distintos, atualizar classificação, retirar um registro, sair e excluir um grupo de teste. Confira também confirmação de e-mail e recuperação de acesso no serviço de autenticação.

Os testes locais executam a migração em PostgreSQL via PGlite, com papéis e identidades distintos, além dos fluxos pessoais no navegador. Isso verifica SQL, isolamento e regras de negócio; não substitui a validação de autenticação por e-mail e rede na hospedagem final. O tamanho de tela do iPad foi testado em navegador; Safari e iPad físico permanecem pendentes.

## Próximas melhorias recomendadas

1. **Templates musicais:** leitura por 7 dias, aquecimento 3 vezes na semana, revisão de repertório e preparação para recital, vinculados às tarefas do professor.
2. **Turmas e cooperação:** clubes permanentes com desafios periódicos, duplas e meta coletiva; papéis de professor e moderador, remoção de participantes e renovação de convites.
3. **Competição com encerramento definitivo:** prazo de publicação retroativa, fechamento e fotografia final da classificação, caso o grupo queira premiar resultados.
4. **Incentivo social:** reações de apoio, comentários e compartilhamento opcional de uma gravação, sempre separado do arquivo privado original.
5. **Sincronização e escala:** fila de publicação com consentimento, atualização em tempo real, paginação do diário, agregação no servidor e limites de uso por grupo.
6. **Constância pessoal:** lembretes configuráveis, comparação com a própria semana anterior e metas adaptáveis sem punição por descanso.

Essa base permite acrescentar regras sem transformar metrônomo, partituras ou IA em dependências dos desafios.
