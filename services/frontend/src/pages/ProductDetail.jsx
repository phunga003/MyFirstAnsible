import { useQuery } from '@tanstack/react-query'
import { useParams, Link } from 'react-router-dom'
import api from '../utils/api'
import { Package, Star, Heart, ShoppingCart, ArrowLeft, Check } from 'lucide-react'

export default function ProductDetail() {
  const { slug } = useParams()

  const { data: product, isLoading } = useQuery({
    queryKey: ['product', slug],
    queryFn: async () => {
      const response = await api.get(`/api/products/products/${slug}`)
      return response.data
    }
  })

  if (isLoading) {
    return (
      <div className="animate-pulse">
        <div className="bg-gray-200 h-8 rounded w-32 mb-6" />
        <div className="grid lg:grid-cols-2 gap-8">
          <div className="bg-gray-200 h-96 rounded-xl" />
          <div className="space-y-4">
            <div className="bg-gray-200 h-8 rounded w-3/4" />
            <div className="bg-gray-200 h-6 rounded w-1/4" />
            <div className="bg-gray-200 h-24 rounded" />
          </div>
        </div>
      </div>
    )
  }

  if (!product) {
    return (
      <div className="text-center py-12">
        <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900">Product not found</h3>
        <Link to="/dashboard/products" className="text-nexus-600 hover:underline mt-2 inline-block">
          Back to products
        </Link>
      </div>
    )
  }

  return (
    <div>
      <Link
        to="/dashboard/products"
        className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-6"
      >
        <ArrowLeft className="w-4 h-4 mr-2" />
        Back to products
      </Link>

      <div className="grid lg:grid-cols-2 gap-8">
        {/* Image */}
        <div className="bg-gray-100 rounded-xl h-96 flex items-center justify-center">
          <Package className="w-32 h-32 text-gray-400" />
        </div>

        {/* Details */}
        <div>
          <div className="flex items-start justify-between">
            <div>
              <span className="text-sm text-nexus-600 font-medium">
                {product.category_name || 'Uncategorized'}
              </span>
              <h1 className="text-3xl font-bold text-gray-900 mt-1">
                {product.name}
              </h1>
            </div>
            <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
              <Heart className="w-6 h-6 text-gray-400" />
            </button>
          </div>

          <div className="flex items-center space-x-4 mt-4">
            <div className="flex items-center">
              {[...Array(5)].map((_, i) => (
                <Star
                  key={i}
                  className={`w-5 h-5 ${
                    i < Math.round(product.rating?.average || 0)
                      ? 'text-yellow-400 fill-yellow-400'
                      : 'text-gray-300'
                  }`}
                />
              ))}
              <span className="ml-2 text-gray-600">
                ({product.rating?.count || 0} reviews)
              </span>
            </div>
          </div>

          <div className="mt-6">
            {product.compare_at_price && (
              <span className="text-xl text-gray-400 line-through mr-3">
                ${parseFloat(product.compare_at_price).toLocaleString()}
              </span>
            )}
            <span className="text-4xl font-bold text-nexus-600">
              ${parseFloat(product.price).toLocaleString()}
            </span>
            <span className="text-gray-500 ml-2">/year</span>
          </div>

          <p className="text-gray-600 mt-6">{product.description}</p>

          <div className="flex items-center space-x-4 mt-8">
            <button className="btn btn-primary flex items-center space-x-2 flex-1">
              <ShoppingCart className="w-5 h-5" />
              <span>Add to Cart</span>
            </button>
            <button className="btn btn-secondary">
              Contact Sales
            </button>
          </div>

          <div className="mt-8 space-y-3">
            {['Enterprise Support', 'Unlimited Users', 'API Access', '99.9% Uptime SLA'].map((feature) => (
              <div key={feature} className="flex items-center text-gray-600">
                <Check className="w-5 h-5 text-green-500 mr-3" />
                {feature}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Reviews */}
      {product.reviews?.length > 0 && (
        <div className="mt-12">
          <h2 className="text-xl font-semibold text-gray-900 mb-6">Customer Reviews</h2>
          <div className="space-y-4">
            {product.reviews.map((review) => (
              <div key={review.id} className="card">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-nexus-100 rounded-full flex items-center justify-center">
                      <span className="text-nexus-700 font-medium">
                        {review.first_name?.[0] || 'U'}
                      </span>
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {review.first_name} {review.last_name}
                      </p>
                      <div className="flex items-center">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`w-4 h-4 ${
                              i < review.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                  <span className="text-sm text-gray-500">
                    {new Date(review.created_at).toLocaleDateString()}
                  </span>
                </div>
                {review.title && (
                  <h4 className="font-medium text-gray-900">{review.title}</h4>
                )}
                <p className="text-gray-600 mt-1">{review.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
