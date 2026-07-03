import { buxaStory } from '../stories/buxa'

// Add a new story set here to make it playable at /stories/:storyId —
// no changes needed in StoryPlayer, StoryViewer, or the story hooks.
const STORY_REGISTRY = {
  buxa: buxaStory,
}

export function getStoryById(id) {
  return STORY_REGISTRY[id] ?? null
}

export function listStorySets() {
  return Object.values(STORY_REGISTRY)
}
