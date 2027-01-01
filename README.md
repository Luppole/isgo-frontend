# ISGO

ISGO is an interactive study group organizer. You make a class, plan lessons, and explain things to each other on a shared whiteboard.

**Try it: [isgo-frontend.vercel.app](https://isgo-frontend.vercel.app)**. This is a demo without a server, so everything stays in your browser. Open a second tab with another name to see both sides.

![A class with a shared whiteboard and a chat](docs/class.png)

## What it does

- **Classes** with a subject and tags. Anyone can find and join them.
- **A shared whiteboard** with a pen, lines, shapes, text, pictures and pages. You see others draw while they draw, and where they point. Undo only takes back your own steps, and a page can be saved as a picture.
- **Lessons** that you can save to your calendar app.
- **Quizzes** for the class. Everyone answers once and then sees the right answers, and whoever made the quiz sees the scores as they come in.
- **Chat** in every class, and private messages between two people.
- **Profiles** with a school and subjects, so others can find you.
- It reconnects by itself when the connection drops, and works on phones.

![The results of a quiz, with the right answers, how many chose each one, and the scores](docs/quiz.png)

![The list of classes](docs/classes.png)

## Run it

You need Node 22.13 or newer.

```sh
npm install
npm run build
npm start
```

Then open http://localhost:3000. The server keeps everything in one SQLite file and needs no other service.

| Setting | Default | What it is |
| --- | --- | --- |
| `PORT` | `3000` | The port of the server |
| `ISGO_DATABASE` | `isgo.db` | The file with all the data |

To let others in, put it behind a web server with HTTPS that also passes WebSockets on.

## How it works

`shared/core.js` holds all the rules: who may read a class, what a drawing may contain, when the right answers of a quiz are shown, and who hears about a change. It knows nothing about networks or files.

- On the server, `server/app.js` connects it to WebSockets and `server/database.js` stores the records in SQLite. Passwords are stored as salted scrypt hashes.
- In the demo, `src/api.js` runs the same file in the browser, with `localStorage` for the data and a `BroadcastChannel` between tabs.

The website asks for `/health` when it opens. If no ISGO server answers, it starts the demo.

## Development

```sh
npm start       # the server, on port 3000
npm run dev     # the website, which passes requests on to the server
npm test        # rules, accounts and two people talking over a real connection
npm run lint
```

## License

[MIT](LICENSE)
