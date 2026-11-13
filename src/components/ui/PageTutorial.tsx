"use client";

import PageHelp, { type PageHelpContent } from "./PageHelp";

export type TutorialStep = { title: string; description: string };
export type TutorialInsight = { title: string; description: string };

type PageTutorialProps = {
 title: string;
 description: string;
 objectives?: string[];
 steps?: TutorialStep[];
 analyses?: TutorialInsight[];
 recommendations?: string[];
 defaultOpen?: boolean;
 compact?: boolean;
};

/** Preserve tutorial content while using the same help drawer and chapters. */
export default function PageTutorial({
 title, description, objectives = [], steps = [], analyses = [], recommendations = [], defaultOpen,
}: PageTutorialProps) {
 const content: PageHelpContent = {
  objective: description,
  objectives,
  audience: [],
  whenToUse: [],
  whyItMatters: "",
  howToRead: [],
  recommendedActions: [],
  workflow: steps,
  analysisTopics: analyses,
  commonMistakes: [],
  bestPractices: recommendations,
  practicalExample: "",
 };
 return <PageHelp title={title} content={content} defaultOpen={defaultOpen}/>;
}
