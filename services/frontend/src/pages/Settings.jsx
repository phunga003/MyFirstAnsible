import { useState } from 'react'
import { Bell, Lock, Globe, Palette, Shield, CreditCard } from 'lucide-react'
import clsx from 'clsx'

const tabs = [
  { id: 'notifications', name: 'Notifications', icon: Bell },
  { id: 'security', name: 'Security', icon: Lock },
  { id: 'preferences', name: 'Preferences', icon: Globe },
  { id: 'appearance', name: 'Appearance', icon: Palette },
  { id: 'privacy', name: 'Privacy', icon: Shield },
  { id: 'billing', name: 'Billing', icon: CreditCard }
]

export default function Settings() {
  const [activeTab, setActiveTab] = useState('notifications')

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Settings</h1>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Tabs */}
        <nav className="lg:w-64 flex-shrink-0">
          <div className="card p-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={clsx(
                  'w-full flex items-center space-x-3 px-4 py-2.5 rounded-lg text-sm font-medium',
                  activeTab === tab.id
                    ? 'bg-nexus-50 text-nexus-700'
                    : 'text-gray-600 hover:bg-gray-100'
                )}
              >
                <tab.icon className="w-5 h-5" />
                <span>{tab.name}</span>
              </button>
            ))}
          </div>
        </nav>

        {/* Content */}
        <div className="flex-1">
          {activeTab === 'notifications' && (
            <div className="card space-y-6">
              <h2 className="text-lg font-semibold text-gray-900">
                Notification Preferences
              </h2>

              <div className="space-y-4">
                {[
                  { name: 'Email notifications', description: 'Receive email updates about your account' },
                  { name: 'Push notifications', description: 'Receive push notifications in your browser' },
                  { name: 'Product updates', description: 'Get notified about new features and improvements' },
                  { name: 'Marketing emails', description: 'Receive promotional emails and offers' },
                  { name: 'Security alerts', description: 'Get notified about security-related events' }
                ].map((item) => (
                  <div key={item.name} className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
                    <div>
                      <p className="font-medium text-gray-900">{item.name}</p>
                      <p className="text-sm text-gray-500">{item.description}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only peer" defaultChecked />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-nexus-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-nexus-600"></div>
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-6">
              <div className="card">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Password</h2>
                <p className="text-gray-600 mb-4">Change your password to keep your account secure</p>
                <button className="btn btn-secondary">Change Password</button>
              </div>

              <div className="card">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Two-Factor Authentication</h2>
                <p className="text-gray-600 mb-4">Add an extra layer of security to your account</p>
                <button className="btn btn-primary">Enable 2FA</button>
              </div>

              <div className="card">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Active Sessions</h2>
                <div className="space-y-3">
                  <div className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-medium text-gray-900">Current Session</p>
                      <p className="text-sm text-gray-500">San Francisco, CA - Chrome on Mac</p>
                    </div>
                    <span className="text-sm text-green-600">Active now</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'preferences' && (
            <div className="card space-y-6">
              <h2 className="text-lg font-semibold text-gray-900">Preferences</h2>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Language
                </label>
                <select className="input w-64">
                  <option>English (US)</option>
                  <option>Spanish</option>
                  <option>French</option>
                  <option>German</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Timezone
                </label>
                <select className="input w-64">
                  <option>Pacific Time (US & Canada)</option>
                  <option>Mountain Time (US & Canada)</option>
                  <option>Central Time (US & Canada)</option>
                  <option>Eastern Time (US & Canada)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Date Format
                </label>
                <select className="input w-64">
                  <option>MM/DD/YYYY</option>
                  <option>DD/MM/YYYY</option>
                  <option>YYYY-MM-DD</option>
                </select>
              </div>
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="card space-y-6">
              <h2 className="text-lg font-semibold text-gray-900">Appearance</h2>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  Theme
                </label>
                <div className="flex space-x-4">
                  {['Light', 'Dark', 'System'].map((theme) => (
                    <button
                      key={theme}
                      className={clsx(
                        'px-6 py-3 rounded-lg border-2 text-sm font-medium',
                        theme === 'Light'
                          ? 'border-nexus-600 text-nexus-600 bg-nexus-50'
                          : 'border-gray-200 text-gray-600 hover:border-gray-300'
                      )}
                    >
                      {theme}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  Sidebar Position
                </label>
                <select className="input w-64">
                  <option>Left</option>
                  <option>Right</option>
                </select>
              </div>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="card space-y-6">
              <h2 className="text-lg font-semibold text-gray-900">Privacy Settings</h2>

              <div className="space-y-4">
                {[
                  { name: 'Profile visibility', description: 'Make your profile visible to other users' },
                  { name: 'Activity status', description: 'Show when you\'re active' },
                  { name: 'Read receipts', description: 'Let others know when you\'ve read their messages' }
                ].map((item) => (
                  <div key={item.name} className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
                    <div>
                      <p className="font-medium text-gray-900">{item.name}</p>
                      <p className="text-sm text-gray-500">{item.description}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only peer" defaultChecked />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-nexus-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-nexus-600"></div>
                    </label>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-gray-200">
                <h3 className="font-medium text-red-600 mb-2">Danger Zone</h3>
                <p className="text-sm text-gray-500 mb-4">Once you delete your account, there is no going back.</p>
                <button className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-medium">
                  Delete Account
                </button>
              </div>
            </div>
          )}

          {activeTab === 'billing' && (
            <div className="space-y-6">
              <div className="card">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Current Plan</h2>
                <div className="flex items-center justify-between p-4 bg-nexus-50 rounded-lg">
                  <div>
                    <p className="font-semibold text-nexus-700">Enterprise Plan</p>
                    <p className="text-sm text-nexus-600">$999/month</p>
                  </div>
                  <button className="btn btn-secondary">Change Plan</button>
                </div>
              </div>

              <div className="card">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Payment Method</h2>
                <div className="flex items-center space-x-4 p-4 border border-gray-200 rounded-lg">
                  <div className="w-12 h-8 bg-gray-200 rounded flex items-center justify-center text-xs font-bold">
                    VISA
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Visa ending in 4242</p>
                    <p className="text-sm text-gray-500">Expires 12/25</p>
                  </div>
                </div>
                <button className="btn btn-secondary mt-4">Update Payment Method</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
