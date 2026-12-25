# Chat do dada

O canal **#geral** é público para leitura. Só a pessoa com a senha do dada pode publicar e apagar mensagens. Todos que souberem essa senha têm as mesmas permissões. Guarde-a em segredo.

## Usar no Windows

1. Abra a pasta `dada-chat` e dê dois cliques em **INICIAR.cmd**. A versão em Downloads já tem a senha local configurada.
2. Deixe a janela do servidor aberta. O navegador abre em [127.0.0.1:3000](http://127.0.0.1:3000). Se a porta estiver ocupada, altere `PORT` no arquivo `.env`.
3. Clique em **Entrar como dada**. Use Enter para publicar e Shift + Enter para pular uma linha. Na engrenagem, use **Sair da conta** ao terminar. No celular, abra o menu lateral para ver a engrenagem.
4. Para testar como visitante no mesmo computador, use uma janela anônima. Abas comuns do mesmo perfil compartilham a sessão.
5. Encerre o servidor com Ctrl + C.

O atalho usa o Node.js 24 ou 26. Se estiver usando a cópia do ZIP, copie `.env.example` para `.env` e informe a senha depois de `DADA_PASSWORD=` antes de usar o atalho. Para executar pelo terminal, use `npm ci` e `npm start`. Nunca abra o HTML diretamente.

## Publicar no Render

Use um repositório em que `render.yaml`, `package.json`, `server.js` e `public/` estejam na raiz. O ZIP de publicação já exclui a senha e o histórico local.

1. Extraia o ZIP e envie o conteúdo a um repositório do GitHub. Se preferir usar a pasta de Downloads, utilize o Git com o `.gitignore` incluído. **Não envie `.env`, `data/` ou `node_modules/`**. Evite arrastar a pasta local inteira para a página do GitHub.
2. Abra o [painel do Render](https://dashboard.render.com/), escolha **New → Blueprint** e conecte o repositório.
3. Na criação, preencha **DADA_PASSWORD** com a senha escolhida para o dada. Para manter o mesmo acesso local e público, use o mesmo valor do arquivo local, sem aspas nem parênteses. Para um endereço público, prefira uma senha longa e exclusiva.
4. Confira os planos e aplique a configuração. O Blueprint cria um Web Service Node e um banco PostgreSQL. A conexão interna é configurada automaticamente em `DATABASE_URL`. O servidor escuta a porta `PORT` do Render. O comando de instalação é `npm ci --omit=dev`, o de inicialização é `npm start` e a verificação de saúde usa `/healthz`.
5. Quando o serviço estiver **Live**, copie o endereço HTTPS com final `.onrender.com` exibido no painel. Compartilhe apenas esse endereço. O nome definitivo é definido pelo Render.
6. Abra uma janela comum e uma anônima, ative o som na anônima, entre como dada na comum e mande uma mensagem. Confira se o alerta chega à anônima.

**Plano gratuito** — Segundo a [documentação do Render](https://render.com/docs/free), o banco gratuito expira após **30 dias**. Para manter o histórico, migre os dados ou atualize o banco antes do vencimento. Há um limite de um banco gratuito ativo por espaço de trabalho. O serviço web gratuito pode dormir após 15 minutos sem tráfego de entrada e demorar cerca de um minuto para acordar.

Se já tiver um banco, crie apenas o Web Service no mesmo ambiente, use os comandos do passo 4 e configure `NODE_ENV=production`, `DADA_PASSWORD` e `DATABASE_URL` com a conexão PostgreSQL apropriada. Use a URL interna para recursos na mesma região do Render. Consulte a [referência de Blueprints](https://render.com/docs/blueprint-spec).

## Comportamento

- O alerta toca para cada envio ao vivo nas abas conectadas com som liberado. Se aparecer **Ativar som**, clique para autorizar. O navegador ou o sistema pode suspender abas em segundo plano, especialmente no celular. Abas fechadas ou silenciadas não tocam. A abertura do histórico é silenciosa. Após uma queda de conexão, o chat busca as mensagens recentes e emite um alerta único se houver novidades.
- A engrenagem permite testar o som e ajustar o volume. O número online conta conexões abertas, inclusive várias abas da mesma pessoa.
- As três mensagens de boas-vindas são exemplos iniciais. O dada pode apagá-las pela lixeira. Para começar sem elas, defina `WELCOME=off` antes do primeiro uso do banco. Se optar por essa configuração, mantenha-a nos próximos deploys.
- Cada mensagem aceita até 2.000 caracteres. A busca com Ctrl + K filtra as mensagens carregadas. O histórico abre com as 100 mais recentes. Use o botão no início do histórico para carregar mais.
- **Salvas** guarda até 200 referências neste navegador. Não publica reações nem envia texto. Mensagens apagadas deixam de ser exibidas.
- O servidor aceita apenas uma instância. As sessões e as conexões de eventos ficam em memória. O login dura até 12 horas ou até o servidor reiniciar. Para trocar a senha publicada, altere `DADA_PASSWORD` no painel e reinicie o serviço.
- O histórico local é gravado em `data/chat.sqlite`. O Render usa o banco PostgreSQL separado. Os envios locais não são enviados ao site hospedado.

## Testes

Com Node instalado, execute `npm test`. Os testes usam uma pasta temporária isolada e verificam autenticação, permissões, dois leitores simultâneos, concorrência, reenvio sem duplicação, exclusão e persistência.

## Arquivos

- `server.js` valida o login, protege as rotas de escrita, publica eventos SSE e serve os arquivos de `public/`.
- `database.js` usa o SQLite integrado ao Node no computador e o cliente pg para PostgreSQL no Render.
- `public/` contém a interface, fontes locais Inter e Outfit, ilustrações e o alerta de 0,8 segundo. As licenças das fontes estão na raiz.
- `render.yaml` define o serviço e o banco. `.env.example` mostra os nomes das variáveis locais.
