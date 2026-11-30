# Diagnóstico de Dependência Digital

LP estática em `index.html`, independente do site do Espaço Ana Carvalho. O índice tem oito respostas com pesos iguais: **Sim = 12,5**, **Parcialmente = 6,25**, **Não = 0**. Assim, quanto menor o índice de autonomia digital, maior a dependência indicada. Faixas: 0–39 alta, 40–69 em construção, 70–100 boa autonomia.

## Estado da integração

O formulário front-end está pronto para chamar um endpoint HTTPS configurado em `CONFIG.submitEndpoint`. O valor está vazio de propósito; sem o backend, não ocorre envio nem armazenamento dos dados. A página nunca deve receber credenciais do WordPress, FluentCRM, Drop Studio ou do provedor de e-mail.

O endpoint deve validar campos e consentimento, aplicar limites contra abuso, gravar/upsert no FluentCRM usando `empresa_nome` e `cargo`, associar a etiqueta `lp_diagnostico_dependencia_digital`, registrar pontuação e respostas e enviar dois e-mails: o resumo ao endereço informado e uma cópia interna para `alex@maquinaderesultados.com.br`. Os dados enviados pelo navegador incluem `source` e `source_tag`; o servidor deve validar esses valores e controlar a etiqueta, sem confiar cegamente no cliente. Deve preservar o status de inscrição existente e não incluir o contato automaticamente na newsletter.

O endpoint fornecido (`/wp-json/dsf/v1/mcp`) é de protocolo MCP; não é um endpoint de submissão de formulário. Não o configure diretamente como `submitEndpoint`. É necessário um endpoint de servidor suportado pelo site/Drop Studio (ou outra função backend com credenciais guardadas no servidor). Não foi possível confirmar documentação pública ou um contrato de escrita do Drop Studio a partir do link informado.

## Publicação

Este diretório foi criado dentro de um workspace que contém o site de reflexologia da Ana e aponta para `reflexologia.anamanicure.com.br`. Não sobrescreva a raiz nem publique este diagnóstico nesse domínio. Publique o diretório em repositório próprio da Máquina de Resultados e configure a hospedagem para `diagnostico-dependencia-digital/` como raiz. A conexão GitHub disponível lista repositórios e grava arquivos em repositórios existentes, mas não oferece criação de repositório.

## Privacidade e resultado

A página pede consentimento explícito e liga à política de privacidade do site da Máquina de Resultados. Confirme que essa política cobre diagnóstico, pontuação e compartilhamento interno antes da operação. A pergunta sobre custo de reconstrução é tratada como autopercepção: o índice não inventa nem estima um valor financeiro.

