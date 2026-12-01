import { Hono } from 'hono';
import type { TaskRequest, TaskResponse } from '@devvit/web/server';
import { syncBlogToReddit } from '../core/blogSync';

export const scheduler = new Hono();

scheduler.post('/blog-sync', async (c) => {
  await c.req.json<TaskRequest>();
  try {
    const result = await syncBlogToReddit();
    console.log('blog-sync:', JSON.stringify(result));
  } catch (error) {
    console.error('blog-sync failed:', error);
  }
  return c.json<TaskResponse>({}, 200);
});
