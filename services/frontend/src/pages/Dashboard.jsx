import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import api from '../utils/api'
import { useAuthStore } from '../store/auth'
import {
  TrendingUp,
  Users,
  Package,
  DollarSign,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react'

const stats = [
  {
    name: 'Total Revenue',
    value: '$45,231.89',
    change: '+20.1%',
    trend: 'up',
    icon: DollarSign
  },
  {
    name: 'Active Users',
    value: '2,338',
    change: '+15.3%',
    trend: 'up',
    icon: Users
  },
  {
    name: 'Products Listed',
    value: '1,234',
    change: '+5.2%',
    trend: 'up',
    icon: Package
  },
  {
    name: 'Conversion Rate',
    value: '3.24%',
    change: '-2.1%',
    trend: 'down',
    icon: TrendingUp
  }
]

export default function Dashboard() {
  const user = useAuthStore((state) => state.user)

  const { data: products, isLoading: productsLoading } = useQuery({
    queryKey: ['featured-products'],
    queryFn: async () => {
      const response = await api.get('/api/products/featured')
      return response.data
    }
  })

  return (
    <div className="space-y-8">
      {/* Welcome */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.firstName || 'User'}
        </h1>
        <p className="text-gray-600 mt-1">
          Here's what's happening with your business today.
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat) => (
          <div key={stat.name} className="card">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 bg-nexus-100 rounded-lg flex items-center justify-center">
                <stat.icon className="w-5 h-5 text-nexus-600" />
              </div>
              <div
                className={`flex items-center text-sm font-medium ${
                  stat.trend === 'up' ? 'text-green-600' : 'text-red-600'
                }`}
              >
                {stat.change}
                {stat.trend === 'up' ? (
                  <ArrowUpRight className="w-4 h-4 ml-1" />
                ) : (
                  <ArrowDownRight className="w-4 h-4 ml-1" />
                )}
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-2xl font-bold text-gray-900">{stat.value}</h3>
              <p className="text-sm text-gray-500 mt-1">{stat.name}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Featured Products */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-gray-900">Featured Products</h2>
          <Link
            to="/dashboard/products"
            className="text-nexus-600 hover:text-nexus-700 text-sm font-medium"
          >
            View all
          </Link>
        </div>

        {productsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="bg-gray-200 h-32 rounded-lg mb-3" />
                <div className="bg-gray-200 h-4 rounded w-3/4 mb-2" />
                <div className="bg-gray-200 h-4 rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {products?.slice(0, 4).map((product) => (
              <Link
                key={product.id}
                to={`/dashboard/products/${product.slug}`}
                className="group"
              >
                <div className="bg-gray-100 rounded-lg h-32 mb-3 flex items-center justify-center group-hover:bg-gray-200 transition-colors">
                  <Package className="w-12 h-12 text-gray-400" />
                </div>
                <h3 className="font-medium text-gray-900 group-hover:text-nexus-600 transition-colors">
                  {product.name}
                </h3>
                <p className="text-nexus-600 font-semibold mt-1">
                  ${parseFloat(product.price).toLocaleString()}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Recent Activity
          </h2>
          <div className="space-y-4">
            {[
              { action: 'New user registered', time: '2 minutes ago', type: 'user' },
              { action: 'Product updated: Enterprise Suite', time: '15 minutes ago', type: 'product' },
              { action: 'New order placed #12345', time: '1 hour ago', type: 'order' },
              { action: 'Password reset requested', time: '2 hours ago', type: 'security' }
            ].map((activity, i) => (
              <div
                key={i}
                className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0"
              >
                <span className="text-gray-700">{activity.action}</span>
                <span className="text-gray-400 text-sm">{activity.time}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Quick Actions
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <button className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 text-left transition-colors">
              <Package className="w-6 h-6 text-nexus-600 mb-2" />
              <span className="font-medium text-gray-900">Add Product</span>
            </button>
            <button className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 text-left transition-colors">
              <Users className="w-6 h-6 text-nexus-600 mb-2" />
              <span className="font-medium text-gray-900">Invite User</span>
            </button>
            <button className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 text-left transition-colors">
              <TrendingUp className="w-6 h-6 text-nexus-600 mb-2" />
              <span className="font-medium text-gray-900">View Analytics</span>
            </button>
            <button className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 text-left transition-colors">
              <DollarSign className="w-6 h-6 text-nexus-600 mb-2" />
              <span className="font-medium text-gray-900">Billing</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
