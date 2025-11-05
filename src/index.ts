import express, { Request, Response } from 'express';

const app = express();
const PORT = process.env.PORT || 5001;

app.get('/', (_req: Request, res: Response) => {
  res.send('Hello from Docker + Node + TypeScript + Nodemon!');
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});