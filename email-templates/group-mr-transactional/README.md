# Modelo de e-mail transacional do Grupo MR

Padrão reutilizável aprovado para e-mails da Máquina de Resultados e do Grupo MR.

## Arquivos

- `mockup-email-transacional.html`: referência visual desktop e mobile.
- `renderer.js`: monta o HTML e a versão em texto e escapa os campos dinâmicos.
- `api/submit.js` usa este renderer no e-mail do diagnóstico.

## Como usar em outro projeto

Copie esta pasta para o projeto ou importe o renderer compartilhado:

```js
const { renderGroupMrTransactionalEmail } = require('./email-templates/grupo-mr-transacional/renderer');

const { html, text } = renderGroupMrTransactionalEmail({
  preheader: 'Resumo curto para a caixa de entrada',
  recipientName: contact.name,
  eyebrow: 'ATUALIZAÇÃO DA SUA SOLICITAÇÃO',
  title: 'Sua solicitação foi recebida',
  paragraphs: ['Recebemos seus dados e entraremos em contato em breve.'],
  primaryAction: { label: 'Ver detalhes', url: 'https://exemplo.com/detalhes' },
  booking: {
    title: 'Quer conversar sobre os próximos passos?',
    description: 'Agende uma conversa com a equipe.',
    label: 'Agendar um bate-papo',
    url: 'https://maquinaderesultados.com.br/agendamento/'
  }
});
```

## Padrão visual e de conteúdo

- Cabeçalho de largura total em grafite/noite, com o logo Grupo MR.
- Conteúdo simples, sem respostas do formulário quando o destino já é um dashboard.
- Ação principal dourada e arredondada; em telas estreitas, ocupa toda a largura.
- Agendamento como link secundário, antes da assinatura.
- Assinatura do Alex Almeida e aviso de privacidade em rodapé escuro com texto branco.
- Não inserir dados pessoais em URLs. Escapar conteúdo dinâmico e usar links HTTPS.

Este renderer serve a e-mails HTML enviados pela aplicação, como os disparados pelo Postmark. Mensagens geradas diretamente pelo Supabase Auth precisam adotar o padrão em seus próprios templates.
