# PDF Noteforge: free, open-source AI PDF reader with notes

**Chat with your PDFs, highlight them and take notes beside them, on your own computer.**

PDF Noteforge is a free, open-source study tool for students, researchers and anyone who learns from PDFs: textbooks, research papers, lecture notes and manuals. It is local-first: the app runs on your computer and your PDFs, notes and chats stay there. There is no account, no subscription and no server to upload to.

Built by [catalystcode.dev](https://catalystcode.dev).

![Runs on macOS, Linux and Windows through WSL](https://img.shields.io/badge/runs%20on-macOS%20%7C%20Linux%20%7C%20Windows%20(WSL)-blue)
![Needs Node.js 22.18 or newer](https://img.shields.io/badge/Node.js-22.18%2B-brightgreen)
![AI: Claude, ChatGPT, Gemini, Groq](https://img.shields.io/badge/AI-Claude%20%7C%20ChatGPT%20%7C%20Gemini%20%7C%20Groq-purple)
![Licence: MIT](https://img.shields.io/badge/licence-MIT-green)

## Why PDF Noteforge

- **Free and open source.** Clone it and run it on your own computer. You don't have to pay for an online "chat with PDF" tool.
- **Private.** PDFs, notes and chats are saved only on your computer. Only when you ask AI, your question and text from the PDF go to the AI company whose key you added.
- **Made for study and research.** The PDF, your notes and the AI chat are side by side, and every answer names the pages it comes from.
- **Your choice of AI.** Use your own API key from Claude, ChatGPT, Gemini or Groq. Gemini and Groq can be used for free, within limits.
- **Next: AI on your own computer.** The next version will add local models, such as Ollama. Asking AI will then be fully private, offline and free.

## Features

**PDF reader**

- Opens every PDF the way you left it: the same page and spot, with the same chat.
- Dark mode that also turns the pages dark, and keeps photos in their colours.
- A library of your PDFs on the home page. Drop a file to add it.

**Highlights**

- Four colours with a meaning: key point (yellow), example (green), doubt (red) and definition (blue).
- Download the PDF with your highlights in it.

**Notes**

- A Markdown notes editor right next to the PDF, one set of notes for each PDF.
- Copy selected text into your notes, or add an AI answer to them with one click.
- Write your own explanation of a word or a sentence. Then point at those words anywhere in the PDF to read it.

**Ask AI (chat with your PDF)**

- Ask a question about the whole PDF, or select text and choose **Explain**, **Translate** or **Ask AI**.
- Answers name their pages, such as [p. 12]. Click one to go there.
- Translate into about 630 languages.
- The AI can read the best pages, all the text, or the PDF file itself with its pictures, which also works for scanned PDFs.
- Formulas and code in answers are shown properly.
- The app shows about what each answer cost, and the total for the month.

## Quick start

You need [Node.js](https://nodejs.org) 22.18 or newer, on macOS or Linux. On Windows, use WSL.

```sh
git clone https://github.com/catalystcode-dev/pdf-noteforge.git
cd pdf-noteforge
./start.sh
```

It opens <http://127.0.0.1:3100>. The first start takes a minute or two, because it installs and builds the app for your computer. Stop it with Ctrl+C.

- On Windows with WSL, open the address in your Windows browser if it doesn't open by itself.
- If another program uses port 3100: `PORT=3200 ./start.sh`
- To start without opening the browser: `BROWSER=none ./start.sh`
- If `./start.sh` says "Permission denied": `bash start.sh`

## Add an AI key

The PDF reader, the highlighter and the notes work without a key. For AI, open **Settings** and paste a key from one of these:

| AI | Where to get a key | Free to use? |
| --- | --- | --- |
| Gemini (Google) | <https://aistudio.google.com/apikey> | Yes, within daily limits |
| Groq | <https://console.groq.com/keys> | Yes, a small free plan |
| Claude (Anthropic) | <https://platform.claude.com/settings/keys> | No, you pay for what you use |
| ChatGPT (OpenAI) | <https://platform.openai.com/api-keys> | No, you pay for what you use |

- A ChatGPT Plus or Claude Pro subscription doesn't include an API key.
- On Gemini's free tier, Google may use what you send to improve its products. Don't send private PDFs there.
- Groq's free plan is small: about 100 questions a day with each model, and only a few pages of the PDF go with each question. It reads text only, so it can't take scanned PDFs.

## How to use it

1. **Add.** Drop a PDF on the home page.
2. **Mark.** Select text to highlight it, copy it into your notes, or ask AI about it.
3. **Explain in your own words.** Select a word or a sentence, choose **Add explanation** and write about it. From then on, pointing at those words shows it, wherever the PDF uses them.
4. **Ask.** Type a question in the chat, or select text and choose Explain, Translate or Ask AI. **Add to notes** puts an answer into your notes.
5. **Keep.** **PDF with highlights** downloads the PDF with your marks in it.

An AI makes mistakes. Check what matters in the PDF itself.

## Privacy and your data

- Everything is in the folder `data`: PDFs, notes, explanations, chats and API keys. Settings shows where the folder is on your computer. To keep it somewhere else, see `.env.example`.
- **Back up `data`, and never share it or put it on GitHub.** Git already leaves it out.
- What goes to the AI company: your question, text from the PDF, and your notes if you tick them. For shorter PDFs that is usually all the text, and for longer ones the pages that fit your question best. For a scanned PDF, or if you choose it, the PDF file itself goes. Nothing goes anywhere else.
- The app answers only on `127.0.0.1`, so other computers can't reach it. It is made for one person on one computer, and has no login.

## What's next

- **Local AI models**, such as Ollama: ask AI with no key, no cost and no internet.

## Questions people ask

**Is it really free?**
Yes. The app is free. The AI companies bill you for what you use with your own key, and Gemini and Groq have free plans.

**Does it work without the internet?**
Reading, highlighting and notes do, after the first start. Ask AI needs the internet until local models are added.

**Can it read scanned PDFs?**
Yes, with Claude, ChatGPT or Gemini: the AI gets the PDF file itself. Groq reads text only.

**Are my PDFs uploaded somewhere?**
No. They are saved on your computer. Only what you ask AI about goes to the AI company you chose.

**Does it run on Windows?**
Yes, inside WSL. It is made for macOS and Linux.

**A new AI model came out. Can I use it?**
Yes. In Settings, "Add a newer model" takes its exact name.

## Move it to another computer

Nothing in the app is tied to one computer: it finds its own folder each time it starts.

1. Stop the app and copy this whole folder to the other computer.
2. There, install Node.js 22.18 or newer from <https://nodejs.org>. Ubuntu's own `nodejs` package may be too old: `node -v` shows the version.
3. Run `./start.sh`. It sees that the folder came from another computer, and installs and builds the app again for this one. That takes a minute or two and needs the internet.

- Your PDFs, notes, explanations, chats and saved keys come along in `data`, and so do the Translate language and the models you chose. To pass the app on without them, leave out `data`, and `.env.local` if you made one.
- `node_modules` and `.next` are big and are made again anyway, so the copy can leave them out.

## Good to know

- Every chat keeps its own place in the PDF, so when you pick another chat, the PDF goes to where you were with it.
- The pages of a PDF are as wide as their pane. Drag the edge of the pane to make them bigger or smaller. A zoom you choose yourself stays as long as the page fits the pane.
- Notes and Ask AI are tabs: one of them is next to the PDF, and switching keeps the PDF as it is. Click the one that's open to give the PDF the whole width. Adding an answer to your notes keeps you in the chat.
- **Add explanation** puts a dashed line under the words, wherever the PDF uses them. It goes by whole words, and capitals don't matter: what you write about “owner” also shows on “Owner”, but not on “ownership”. To change or delete it, select the words again and choose the same button. The words have to be on one page. Explanations stay in the app, so a PDF you download doesn't have them.
- **Dark mode:** the button is at the bottom of the menu, and at the top while you read. It changes only the screen: the file and a print stay as they are. Until you choose, the app is light or dark like your computer, and in Settings you can go back to that.
- If Claude declines a question, another Claude model may answer it instead. The answer then says which one.
- **Translate** asks for the language the first time, and then keeps it. Change it in Settings, where “Another language…” takes one that is missing from the list.

## For developers

Built with Next.js, React and TypeScript. Data is in SQLite, through Node's own `node:sqlite`. AI goes through the Vercel AI SDK, and PDFs are shown with EmbedPDF.

```sh
npm run dev        # with live reload
npm test           # uses a pretend AI, costs nothing
npm run typecheck
npm run lint
```

- `lib/` has the logic, without any React. `app/api/` is a thin layer over it.
- Only `lib/ai/` talks to an AI: `chat.ts` answers questions about a PDF.
- The app answers only on `127.0.0.1`, and `lib/guard.ts` checks that every request comes from its own pages.
- `start.sh` asks `scripts/prepare.ts` whether the installed packages and the build fit this computer and this folder. It compares what is in the files, not their dates, because a copy changes the dates.
- Some names inside still say "studio" (such as `data/studio.db` and `STUDIO_DATA_DIR`), from the app's first name. They stay, so data made before keeps working.

Bug reports and pull requests are welcome.

## Who made it

PDF Noteforge is built by [catalystcode.dev](https://catalystcode.dev).

## Licence

[MIT](LICENSE): you may use, change and share it freely.

It stands on other open-source work: Next.js, React, the EmbedPDF viewer, the Vercel AI SDK, MDXEditor, KaTeX and Lucide icons. The heading font is Fraunces, under the SIL Open Font License, with its licence beside the font file. The language names come from Unicode CLDR.
