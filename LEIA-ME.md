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
Atualizou o app? Incremente `C='inventa3d-v1'` no sw.js.
