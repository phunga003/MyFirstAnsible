import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../utils/api'
import { Package, Search, Filter, Star } from 'lucide-react'
import clsx from 'clsx'

export default function Products() {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const response = await api.get('/api/categories')
      return response.data
    }
  })

  const { data: productsData, isLoading } = useQuery({
    queryKey: ['products', search, category],
    queryFn: async () => {
      const params = new URLSearchParams()
      if (search) params.append('search', search)
      if (category) params.append('category', category)
      const response = await api.get(`/api/products/products?${params}`)
      return response.data
    }
  })

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <p className="text-gray-600 mt-1">
            Browse our catalog of enterprise solutions
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input pl-10"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="input w-full sm:w-48"
          >
            <option value="">All Categories</option>
            {categories?.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Products Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="card animate-pulse">
              <div className="bg-gray-200 h-40 rounded-lg mb-4" />
              <div className="bg-gray-200 h-5 rounded w-3/4 mb-2" />
              <div className="bg-gray-200 h-4 rounded w-1/2 mb-4" />
              <div className="bg-gray-200 h-6 rounded w-1/3" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {productsData?.products?.map((product) => (
              <Link
                key={product.id}
                to={`/dashboard/products/${product.slug}`}
                className="card hover:shadow-md transition-shadow group"
              >
                <div className="bg-gray-100 rounded-lg h-40 mb-4 flex items-center justify-center group-hover:bg-gray-200 transition-colors">
                  <Package className="w-16 h-16 text-gray-400" />
                </div>

                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-gray-900 group-hover:text-nexus-600 transition-colors">
                      {product.name}
                    </h3>
                    <p className="text-sm text-gray-500 mt-1">
                      {product.category_name || 'Uncategorized'}
                    </p>
                  </div>
                  {product.is_featured && (
                    <span className="px-2 py-1 bg-nexus-100 text-nexus-700 text-xs font-medium rounded">
                      Featured
                    </span>
                  )}
                </div>

                <p className="text-gray-600 text-sm mt-3 line-clamp-2">
                  {product.short_description || product.description?.slice(0, 100)}
                </p>

                <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
                  <div className="flex items-center space-x-1">
                    <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                    <span className="text-sm text-gray-600">4.8</span>
                  </div>
                  <div className="text-right">
                    {product.compare_at_price && (
                      <span className="text-sm text-gray-400 line-through mr-2">
                        ${parseFloat(product.compare_at_price).toLocaleString()}
                      </span>
                    )}
                    <span className="text-lg font-bold text-nexus-600">
                      ${parseFloat(product.price).toLocaleString()}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {productsData?.products?.length === 0 && (
            <div className="text-center py-12">
              <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900">No products found</h3>
              <p className="text-gray-500 mt-1">Try adjusting your search or filters</p>
            </div>
          )}

          {/* Pagination */}
          {productsData?.pagination && productsData.pagination.total > 20 && (
            <div className="flex justify-center">
              <nav className="flex items-center space-x-2">
                <button className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50">
                  Previous
                </button>
                <button className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50">
                  Next
                </button>
              </nav>
            </div>
          )}
        </>
      )}
    </div>
  )
}
