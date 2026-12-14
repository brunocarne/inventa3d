# Inventa 3D — PWA de orçamentos

## Publicar no GitHub Pages (grátis, HTTPS)
1. Crie repo público `inventa3d` no GitHub.
2. Envie todos os arquivos desta pasta para a raiz (main).
3. Settings → Pages → Source: "Deploy from a branch" → main / (root) → Save.
4. Acesse https://SEU-USUARIO.github.io/inventa3d/

CLI (gh):
    gh repo create inventa3d --public --source=. --push
    gh api -X POST repos/{owner}/inventa3d/pages -f "source[branch]=main" -f "source[path]=/"

## Instalar no iPhone
Safari → abrir a URL → Compartilhar → "Adicionar à Tela de Início".

## Dados
Ficam no aparelho (localStorage). Use Config → Exportar backup.
Testes (Node, sem dependências): `node --test`.
Atualizou o app? Incremente `C='inventa3d-vN'` no sw.js.

## Segurança (repo público)
- **Sem dados no servidor:** clientes/orçamentos ficam no localStorage do aparelho. O repo contém só código.
- **`.gitignore`** bloqueia backups (`*backup*.json`), PDFs e planilhas — nunca suba dados de clientes (LGPD).
- **CSP** via `<meta>`: só scripts do próprio domínio, sem inline, sem conexões externas.
- **jsPDF hospedado no repo** (MIT, `LICENSE-jspdf.txt`): sem dependência de CDN em tempo de execução.
- **Entrada saneada:** todo texto renderizado é escapado; backup importado é validado (tipos, limites, máx. 20 MB).
- **Service worker** só cacheia arquivos do próprio site.
- Conta GitHub: mantenha **2FA** ativo; em Settings → Pages marque **Enforce HTTPS**.
- Limite conhecido: GitHub Pages não permite cabeçalhos HTTP (`frame-ancestors`, HSTS custom); risco baixo para app sem login.
