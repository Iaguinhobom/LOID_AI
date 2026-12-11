# LOID AI — Cloudflare Workers Edition (ObitoTech Powered)

Plataforma multimodal do **LOID AI** (criado por **Iago Oliveira**), operando **100% sem chave paga obrigatória** com todas as APIs da **ObitoTech (https://obitotechapis.devs.surf/)** centralizadas em `src/apis.js`.

---

## Recursos incluídos
- **Todos os Modelos de IA sem Key**: GPT-5.4 Mini, GPT-6 Luna (o3), Claude Haiku 4.5, Qwen 3.8 27B, GPT-OSS 120B, GPT-OSS 20B, Llama/Tinfoil 120B, Mistral Small, Gemma 4 31B, Pollinations GPT, Compound 120B e Gerador de Imagens (`/ai/imagine`).
- **Modos do LOID**: `Rápido`, `Equilibrado` e `Profundo` separados da escolha de modelo.
- **Voz Completa sem Key**: Transcrição do microfone via Whisper (`/ai/whisper`) + Resposta inteligente + Síntese de fala WAV (`/ai/tts`).
- **Leitura de Imagens e Arquivos**: OCR no navegador + perfil visual de imagens + leitura de arquivos de texto/código/PDF + transcrição de áudio.
- **Central com 130+ APIs ObitoTech**: Busca, YouTube, YouTube Music, Spotify, Downloaders (TikTok, Instagram, Twitter, Pinterest, MediaFire), Clima, Wikipédia, Ephoto 360, QR Code, Perfis GitHub/Redes e mais.

## Publicação pelo Termux (Android) + GitHub
Como o pacote `workerd` do Wrangler não suporta ARM64 nativo no Android/Termux, suba para o GitHub conectado ao Cloudflare Workers:
```bash
cd ~/LOID_AI
unzip -o ~/storage/downloads/LOID_AI_ATUALIZADO.zip -d .
git add .
git commit -m "LOID AI 3.0 com todas as APIs ObitoTech"
git push origin main
```
