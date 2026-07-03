import { useNavigate, useParams } from 'react-router-dom'
import { X } from 'lucide-react'
import { getStoryById } from '../data/repositories/storyRepository'
import StoryPlayer from '../components/stories/StoryPlayer'
import '../styles/stories.css'

export default function StoryViewer() {
  const { storyId } = useParams()
  const navigate = useNavigate()
  const story = getStoryById(storyId)

  const handleClose = () => {
    if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }

  if (!story) {
    return (
      <div className="st-viewer st-viewer--empty">
        <p>This story isn't available.</p>
        <button className="st-close-btn" onClick={handleClose} aria-label="Close"><X size={20} /></button>
      </div>
    )
  }

  return <StoryPlayer story={story} onClose={handleClose} />
}
