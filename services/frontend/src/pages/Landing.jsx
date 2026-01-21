import { Link } from 'react-router-dom'
import { ArrowRight, Shield, Zap, Cloud, Users, BarChart3, Lock } from 'lucide-react'

const features = [
  {
    icon: Cloud,
    title: 'Cloud-Native',
    description: 'Built from the ground up for Kubernetes. Scale infinitely.'
  },
  {
    icon: Shield,
    title: 'Enterprise Security',
    description: 'Zero-trust architecture with end-to-end encryption.'
  },
  {
    icon: Zap,
    title: 'Lightning Fast',
    description: 'Sub-millisecond latency with global edge caching.'
  },
  {
    icon: Users,
    title: 'Team Collaboration',
    description: 'Real-time messaging and workflow automation.'
  },
  {
    icon: BarChart3,
    title: 'Analytics',
    description: 'AI-powered insights for smarter decisions.'
  },
  {
    icon: Lock,
    title: 'Compliance Ready',
    description: 'SOC2, GDPR, and HIPAA compliant out of the box.'
  }
]

export default function Landing() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-nexus-900 to-gray-900">
      {/* Header */}
      <header className="border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-10 h-10 bg-nexus-500 rounded-xl flex items-center justify-center">
              <span className="text-white font-bold text-xl">N</span>
            </div>
            <span className="text-white font-semibold text-xl">NexusCloud</span>
          </div>
          <div className="flex items-center space-x-4">
            <Link
              to="/login"
              className="text-white/80 hover:text-white transition-colors px-4 py-2"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="bg-nexus-500 hover:bg-nexus-600 text-white px-5 py-2 rounded-lg font-medium transition-colors"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-7xl mx-auto px-6 py-24 text-center">
        <div className="inline-flex items-center space-x-2 bg-white/10 rounded-full px-4 py-1.5 mb-8">
          <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
          <span className="text-white/80 text-sm">Now in Public Beta</span>
        </div>

        <h1 className="text-5xl md:text-7xl font-bold text-white mb-6 leading-tight">
          Enterprise Commerce,
          <br />
          <span className="text-nexus-400">Reimagined</span>
        </h1>

        <p className="text-xl text-white/70 max-w-2xl mx-auto mb-10">
          The next-generation B2B platform built for scale. Cloud-native architecture,
          AI-powered insights, and enterprise security - all in one platform.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link
            to="/register"
            className="inline-flex items-center space-x-2 bg-nexus-500 hover:bg-nexus-600 text-white px-8 py-3 rounded-lg font-medium transition-colors"
          >
            <span>Start Free Trial</span>
            <ArrowRight className="w-5 h-5" />
          </Link>
          <a
            href="#features"
            className="inline-flex items-center space-x-2 text-white/80 hover:text-white px-8 py-3"
          >
            <span>Learn More</span>
          </a>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-8 max-w-3xl mx-auto mt-20">
          <div>
            <div className="text-4xl font-bold text-white">10K+</div>
            <div className="text-white/60 mt-1">Enterprise Clients</div>
          </div>
          <div>
            <div className="text-4xl font-bold text-white">99.99%</div>
            <div className="text-white/60 mt-1">Uptime SLA</div>
          </div>
          <div>
            <div className="text-4xl font-bold text-white">$2B+</div>
            <div className="text-white/60 mt-1">Transactions/Year</div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="max-w-7xl mx-auto px-6 py-24">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
            Built for the Modern Enterprise
          </h2>
          <p className="text-white/60 text-lg max-w-2xl mx-auto">
            Everything you need to run your business, built on cutting-edge technology.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="bg-white/5 border border-white/10 rounded-2xl p-6 hover:bg-white/10 transition-colors"
            >
              <div className="w-12 h-12 bg-nexus-500/20 rounded-xl flex items-center justify-center mb-4">
                <feature.icon className="w-6 h-6 text-nexus-400" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">
                {feature.title}
              </h3>
              <p className="text-white/60">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-7xl mx-auto px-6 py-24">
        <div className="bg-gradient-to-r from-nexus-600 to-nexus-500 rounded-3xl p-12 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
            Ready to Transform Your Business?
          </h2>
          <p className="text-white/80 text-lg mb-8 max-w-xl mx-auto">
            Join thousands of enterprises already using NexusCloud to power their operations.
          </p>
          <Link
            to="/register"
            className="inline-flex items-center space-x-2 bg-white text-nexus-700 px-8 py-3 rounded-lg font-semibold hover:bg-gray-100 transition-colors"
          >
            <span>Get Started for Free</span>
            <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-12">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <p className="text-white/40 text-sm">
            &copy; 2024 NexusCloud Inc. All rights reserved.
            <br />
            <span className="text-xs">Backed by Y Combinator</span>
          </p>
        </div>
      </footer>
    </div>
  )
}
