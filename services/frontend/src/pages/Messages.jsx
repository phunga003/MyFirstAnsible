import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import api from '../utils/api'
import { Mail, Send, Inbox, Loader2 } from 'lucide-react'
import clsx from 'clsx'

export default function Messages() {
  const [folder, setFolder] = useState('inbox')
  const [selectedMessage, setSelectedMessage] = useState(null)

  const { data, isLoading } = useQuery({
    queryKey: ['messages', folder],
    queryFn: async () => {
      const response = await api.get(`/api/messages?folder=${folder}`)
      return response.data
    }
  })

  return (
    <div className="h-[calc(100vh-12rem)]">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Messages</h1>
        <button className="btn btn-primary flex items-center space-x-2">
          <Send className="w-4 h-4" />
          <span>Compose</span>
        </button>
      </div>

      <div className="card h-full overflow-hidden flex">
        {/* Sidebar */}
        <div className="w-64 border-r border-gray-200 p-4">
          <nav className="space-y-1">
            <button
              onClick={() => setFolder('inbox')}
              className={clsx(
                'w-full flex items-center space-x-3 px-4 py-2.5 rounded-lg text-sm font-medium',
                folder === 'inbox'
                  ? 'bg-nexus-50 text-nexus-700'
                  : 'text-gray-600 hover:bg-gray-100'
              )}
            >
              <Inbox className="w-5 h-5" />
              <span>Inbox</span>
              <span className="ml-auto bg-nexus-100 text-nexus-700 text-xs px-2 py-0.5 rounded-full">
                {data?.messages?.filter((m) => !m.is_read).length || 0}
              </span>
            </button>
            <button
              onClick={() => setFolder('sent')}
              className={clsx(
                'w-full flex items-center space-x-3 px-4 py-2.5 rounded-lg text-sm font-medium',
                folder === 'sent'
                  ? 'bg-nexus-50 text-nexus-700'
                  : 'text-gray-600 hover:bg-gray-100'
              )}
            >
              <Send className="w-5 h-5" />
              <span>Sent</span>
            </button>
          </nav>
        </div>

        {/* Message List */}
        <div className="flex-1 flex">
          <div className="w-80 border-r border-gray-200 overflow-y-auto">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
              </div>
            ) : data?.messages?.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center px-4">
                <Mail className="w-12 h-12 text-gray-300 mb-4" />
                <p className="text-gray-500">No messages</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {data?.messages?.map((message) => (
                  <button
                    key={message.id}
                    onClick={() => setSelectedMessage(message)}
                    className={clsx(
                      'w-full text-left p-4 hover:bg-gray-50 transition-colors',
                      selectedMessage?.id === message.id && 'bg-nexus-50',
                      !message.is_read && 'bg-blue-50'
                    )}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-medium text-gray-900 text-sm">
                        {folder === 'inbox'
                          ? `${message.from_first_name || 'Unknown'} ${message.from_last_name || ''}`
                          : `${message.to_first_name || 'Unknown'} ${message.to_last_name || ''}`}
                      </span>
                      <span className="text-xs text-gray-400">
                        {new Date(message.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-gray-700 truncate">
                      {message.subject || '(No subject)'}
                    </p>
                    <p className="text-sm text-gray-500 truncate">{message.body}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Message Detail */}
          <div className="flex-1 p-6 overflow-y-auto">
            {selectedMessage ? (
              <div>
                <h2 className="text-xl font-semibold text-gray-900 mb-2">
                  {selectedMessage.subject || '(No subject)'}
                </h2>
                <div className="flex items-center space-x-4 text-sm text-gray-500 mb-6">
                  <span>
                    From:{' '}
                    {folder === 'inbox'
                      ? selectedMessage.from_email
                      : 'You'}
                  </span>
                  <span>
                    {new Date(selectedMessage.created_at).toLocaleString()}
                  </span>
                </div>
                <div className="prose prose-sm max-w-none">
                  <p>{selectedMessage.body}</p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <Mail className="w-16 h-16 text-gray-300 mb-4" />
                <p className="text-gray-500">Select a message to read</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
