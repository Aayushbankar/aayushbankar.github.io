import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const research = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/research' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    publishDate: z.date(),
    updatedDate: z.date().optional(),
    draft: z.boolean().default(false).optional(),
    author: z.string().default('Aayush Bankar'),
    category: z.enum([
      'Kernel & Exploitation',
      'Android Internals',
      'Verifiable Systems',
      'AI Engineering',
      'LLM Tooling',
    ]),
    tags: z.array(z.string()),
    cveId: z.string().optional(),
    verifiableLedgerUrl: z.string().optional(),
    featured: z.boolean().default(false),
  }),
});

const blog = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    publishDate: z.date(),
    updatedDate: z.date().optional(),
    draft: z.boolean().default(false).optional(),
    author: z.string().default('Aayush Bankar'),
    category: z.enum([
      'Systems & Security',
      'AI & ML Internals',
      'Build Logs',
      'Challenge Notes',
    ]),
    tags: z.array(z.string()),
    series: z.string().optional(),
    dayNumber: z.number().optional(),
    relatedResearchSlug: z.string().optional(),
  }),
});

export const collections = { research, blog };
